import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { Dataset, DatasetVersion } from '../../../datasets/models/dataset';
import { DatasetService } from '../../../datasets/services/dataset';

import { DatasetUsageType, MlModel, ModelVersionCreatePayload } from '../../models/ml-model';
import { DATASET_USAGE_LABELS } from '../../models/ml-model-labels';
import { MlModelService } from '../../services/ml-model';

type VersionField = 'version_number' | 'artifact_uri' | 'checksum';

type UsageGroup = FormGroup<{
  dataset_id: FormControl<number | null>;
  dataset_version_id: FormControl<string>;
  usage_type: FormControl<DatasetUsageType>;
}>;

type LoadState = 'loading' | 'ready' | 'error' | 'not-found';

interface UsageState {
  versions: DatasetVersion[];
  nextCursor: string | null;
  loading: boolean;
  error: string;
}

interface ApiProblem {
  detail?: string;
  errors?: {
    field: string;
    message: string;
  }[];
}

function positiveInteger(control: AbstractControl): ValidationErrors | null {
  const value = control.value;

  if (value === null || value === '') {
    return null;
  }

  return Number.isInteger(value) && value >= 1 && value <= 2_147_483_647
    ? null
    : { positiveInteger: true };
}

function validS3Uri(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;

  if (!value) {
    return null;
  }

  const match = /^s3:\/\/([^/]+)\/(.+)$/.exec(value);

  if (!match) {
    return { invalidS3Uri: true };
  }

  const [, bucket, key] = match;

  const validBucket =
    /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) &&
    !bucket.includes('..') &&
    !/^\d+(?:\.\d+){3}$/.test(bucket) &&
    !['xn--', 'sthree-', 'amzn-s3-demo-'].some((prefix) => bucket.startsWith(prefix)) &&
    !['-s3alias', '--ol-s3', '.mrap', '--x-s3', '--table-s3'].some((suffix) =>
      bucket.endsWith(suffix),
    );

  const segments = key.split('/');

  const validKey =
    key.length <= 1024 &&
    segments.every(
      (segment) => /^[A-Za-z0-9._~-]+$/.test(segment) && segment !== '.' && segment !== '..',
    );

  return validBucket && validKey ? null : { invalidS3Uri: true };
}

function matchingVersion(control: AbstractControl): ValidationErrors | null {
  const versionNumber = control.get('version_number')?.value;
  const artifactUri = control.get('artifact_uri')?.value as string;

  if (!Number.isInteger(versionNumber) || versionNumber < 1 || !artifactUri) {
    return null;
  }

  const segments = artifactUri.split('/').slice(3, -1);

  return segments.includes(`v${versionNumber}`) ? null : { versionSegment: true };
}

function validDatasetUsages(control: AbstractControl): ValidationErrors | null {
  const usages = control.getRawValue() as {
    dataset_version_id: string;
    usage_type: DatasetUsageType;
  }[];

  const ids = usages.map((usage) => usage.dataset_version_id).filter(Boolean);

  const errors: ValidationErrors = {};

  if (
    !usages.some((usage) => usage.usage_type === 'training' && Boolean(usage.dataset_version_id))
  ) {
    errors['trainingRequired'] = true;
  }

  if (new Set(ids).size !== ids.length) {
    errors['duplicateDatasetVersion'] = true;
  }

  return Object.keys(errors).length ? errors : null;
}

@Component({
  selector: 'app-model-version-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './model-version-form.html',
  styleUrl: './model-version-form.scss',
})
export class ModelVersionForm implements OnInit {
  private readonly modelService = inject(MlModelService);
  private readonly datasetService = inject(DatasetService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly id = input.required<string>();

  readonly model = signal<MlModel | null>(null);
  readonly loadState = signal<LoadState>('loading');

  readonly datasets = signal<Dataset[]>([]);
  readonly datasetsLoading = signal(false);
  readonly datasetsError = signal('');
  readonly nextDatasetPage = signal<number | null>(null);

  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly submitError = signal('');

  readonly serverErrors = signal<Record<string, string>>({});

  readonly usageStates = signal<Map<UsageGroup, UsageState>>(new Map());

  readonly usageOptions = Object.entries(DATASET_USAGE_LABELS);

  readonly cancelLink = computed(() => ['/models', this.id()]);

  readonly form = this.fb.group(
    {
      version_number: [null as number | null, [Validators.required, positiveInteger]],
      artifact_uri: ['', [Validators.required, Validators.maxLength(2048), validS3Uri]],
      checksum: ['', [Validators.required, Validators.pattern(/^[a-f0-9]{64}$/)]],
      dataset_usages: this.fb.array<UsageGroup>([], { validators: [validDatasetUsages] }),
    },
    {
      validators: [matchingVersion],
    },
  );

  get usages() {
    return this.form.controls.dataset_usages;
  }

  constructor() {
    this.form.valueChanges.subscribe(() => {
      if (Object.keys(this.serverErrors()).length) {
        this.serverErrors.set({});
      }
    });
  }

  ngOnInit(): void {
    this.addUsage();
    this.loadModel();
    this.loadDatasets();
  }

  loadModel(): void {
    this.loadState.set('loading');

    this.modelService.get(this.id()).subscribe({
      next: (model) => {
        this.model.set(model);
        this.loadState.set('ready');
      },
      error: (response: HttpErrorResponse) => {
        this.loadState.set(
          response.status === 404 || response.status === 400 ? 'not-found' : 'error',
        );
      },
    });
  }

  loadDatasets(page = 1): void {
    if (this.datasetsLoading()) {
      return;
    }

    this.datasetsLoading.set(true);
    this.datasetsError.set('');

    this.datasetService.list(page).subscribe({
      next: (response) => {
        this.datasets.update((current) =>
          page === 1 ? response.results : [...current, ...response.results],
        );

        this.nextDatasetPage.set(response.next ? page + 1 : null);

        this.datasetsLoading.set(false);
      },
      error: () => {
        this.datasetsError.set('No se pudo cargar el catálogo de datasets.');
        this.datasetsLoading.set(false);
      },
    });
  }

  loadMoreDatasets(): void {
    const page = this.nextDatasetPage();

    if (page !== null) {
      this.loadDatasets(page);
    }
  }

  addUsage(): void {
    if (this.saving()) {
      return;
    }

    const usage: UsageGroup = this.fb.group({
      dataset_id: [null as number | null, Validators.required],
      dataset_version_id: ['', Validators.required],
      usage_type: ['training' as DatasetUsageType, Validators.required],
    });

    this.usages.push(usage);

    this.setUsageState(usage, {
      versions: [],
      nextCursor: null,
      loading: false,
      error: '',
    });
  }

  removeUsage(index: number): void {
    if (this.saving()) {
      return;
    }

    const usage = this.usages.at(index);

    if (!usage) {
      return;
    }

    this.usages.removeAt(index);

    this.usageStates.update((current) => {
      const updated = new Map(current);
      updated.delete(usage);
      return updated;
    });
  }

  usageState(usage: UsageGroup): UsageState | undefined {
    return this.usageStates().get(usage);
  }

  private setUsageState(usage: UsageGroup, state: UsageState): void {
    this.usageStates.update((current) => {
      const updated = new Map(current);
      updated.set(usage, state);
      return updated;
    });
  }

  onDatasetChange(usage: UsageGroup): void {
    usage.controls.dataset_version_id.setValue('');

    this.setUsageState(usage, {
      versions: [],
      nextCursor: null,
      loading: false,
      error: '',
    });

    if (usage.controls.dataset_id.value !== null) {
      this.loadDatasetVersions(usage);
    }
  }

  loadDatasetVersions(usage: UsageGroup, cursor?: string): void {
    const datasetId = usage.controls.dataset_id.value;

    if (datasetId === null) {
      return;
    }

    const previous = this.usageState(usage);

    const requestState: UsageState = {
      versions: cursor ? (previous?.versions ?? []) : [],
      nextCursor: cursor ?? null,
      loading: true,
      error: '',
    };

    this.setUsageState(usage, requestState);

    this.datasetService.listVersions(datasetId, cursor).subscribe({
      next: (response) => {
        if (!this.usages.controls.includes(usage) || this.usageState(usage) !== requestState) {
          return;
        }

        this.setUsageState(usage, {
          versions: [...requestState.versions, ...response.items],
          nextCursor: response.next_cursor,
          loading: false,
          error: '',
        });
      },
      error: () => {
        if (!this.usages.controls.includes(usage) || this.usageState(usage) !== requestState) {
          return;
        }

        this.setUsageState(usage, {
          ...requestState,
          loading: false,
          error: 'No se pudieron cargar las versiones.',
        });
      },
    });
  }

  loadMoreVersions(usage: UsageGroup): void {
    const cursor = this.usageState(usage)?.nextCursor;

    if (cursor) {
      this.loadDatasetVersions(usage, cursor);
    }
  }

  errorFor(field: VersionField): string {
    const serverError = this.serverErrors()[`/${field}`];

    if (serverError) {
      return serverError;
    }

    const control = this.form.controls[field];

    if (!this.submitted() && !control.touched && !control.dirty) {
      return '';
    }

    if (control.hasError('required')) {
      return 'Este campo es obligatorio.';
    }

    if (control.hasError('positiveInteger')) {
      return 'Introduce un entero entre 1 y 2147483647.';
    }

    if (control.hasError('maxlength')) {
      return 'La referencia supera la longitud permitida.';
    }

    if (control.hasError('invalidS3Uri')) {
      return 'Introduce una referencia S3 válida a un objeto.';
    }

    if (control.hasError('pattern')) {
      return 'Introduce un SHA-256 de 64 caracteres hexadecimales en minúsculas.';
    }

    if (field === 'artifact_uri' && this.form.hasError('versionSegment')) {
      return `Incluye el segmento v${this.form.controls.version_number.value} antes del archivo.`;
    }

    return '';
  }

  usageError(index: number, field: 'dataset_id' | 'dataset_version_id' | 'usage_type'): string {
    const serverError = this.serverErrors()[`/dataset_usages/${index}/${field}`];

    if (serverError) {
      return serverError;
    }

    const control = this.usages.at(index).controls[field];

    if (control.hasError('required') && (control.touched || this.submitted())) {
      return 'Este campo es obligatorio.';
    }

    return '';
  }

  usagesError(): string {
    const serverError = this.serverErrors()['/dataset_usages'];

    if (serverError) {
      return serverError;
    }

    if (!this.submitted() && !this.usages.touched) {
      return '';
    }

    if (this.usages.hasError('duplicateDatasetVersion')) {
      return 'Cada versión de dataset solo puede aparecer una vez.';
    }

    if (this.usages.hasError('trainingRequired')) {
      return 'Incluye al menos un dataset de entrenamiento.';
    }

    return '';
  }

  save(): void {
    if (this.saving() || this.loadState() !== 'ready') {
      return;
    }

    this.submitted.set(true);
    this.submitError.set('');
    this.serverErrors.set({});

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitError.set('Revisa los campos marcados antes de guardar.');
      return;
    }

    const value = this.form.getRawValue();

    const payload: ModelVersionCreatePayload = {
      version_number: value.version_number!,
      artifact_uri: value.artifact_uri,
      checksum: value.checksum,
      dataset_usages: value.dataset_usages.map((usage) => ({
        dataset_version_id: usage.dataset_version_id,
        usage_type: usage.usage_type,
      })),
    };

    this.saving.set(true);
    this.form.disable({ emitEvent: false });

    this.modelService.createVersion(this.id(), payload).subscribe({
      next: () => {
        this.form.enable({ emitEvent: false });
        this.saving.set(false);
        void this.router.navigate(['/models', this.id()]);
      },
      error: (response: HttpErrorResponse) => {
        this.form.enable({ emitEvent: false });
        this.saving.set(false);
        this.handleError(response);
      },
    });
  }

  private handleError(response: HttpErrorResponse): void {
    const problem = response.error as ApiProblem | null;

    if (response.status === 409) {
      this.serverErrors.set({
        '/version_number': 'El número de versión ya existe para este modelo.',
      });

      this.submitError.set('El número de versión debe ser único.');
      return;
    }

    if (response.status === 422) {
      const errors: Record<string, string> = {};

      for (const error of problem?.errors ?? []) {
        errors[error.field] = error.message;
      }

      this.serverErrors.set(errors);
      this.submitError.set(problem?.detail || 'Revisa los campos indicados.');
      return;
    }

    if (response.status === 403) {
      this.submitError.set('Tu perfil no tiene permiso para registrar versiones.');
      return;
    }

    if (response.status === 404) {
      this.submitError.set('El modelo no existe o el registro de versiones no está disponible.');
      return;
    }

    this.submitError.set('No se pudo registrar la versión. Inténtalo nuevamente.');
  }
}
