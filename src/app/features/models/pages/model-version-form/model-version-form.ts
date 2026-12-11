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
import { classifyExternalReference } from '../../../../shared/utils/external-reference';

import { Dataset, DatasetVersion } from '../../../datasets/models/dataset';
import { DatasetService } from '../../../datasets/services/dataset';

import {
  DatasetUsageType,
  MlModel,
  ModelCatalogEntry,
  ModelVersionCreatePayload,
} from '../../models/ml-model';
import { DATASET_USAGE_LABELS, versionLabel } from '../../models/ml-model-labels';
import { MlModelService } from '../../services/ml-model';

type VersionField = 'version_label' | 'algorithm' | 'status_id' | 'artifact_uri' | 'checksum';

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

function validArtifactUri(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;

  if (!value) {
    return null;
  }

  return classifyExternalReference(value) === 'invalid' ? { invalidArtifactUri: true } : null;
}

function validVersionLabel(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;
  const trimmed = value.trim();

  if (!trimmed) {
    return { required: true };
  }
  if (trimmed.length > 100) {
    return { maxlength: { requiredLength: 100, actualLength: trimmed.length } };
  }
  return null;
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
  readonly statusOptions = signal<ModelCatalogEntry[]>([]);
  readonly statusState = signal<'loading' | 'ready' | 'error'>('loading');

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
  readonly versionLabel = versionLabel;

  readonly cancelLink = computed(() => ['/models', this.id()]);

  readonly form = this.fb.group({
    version_label: ['', validVersionLabel],
    algorithm: ['', Validators.maxLength(160)],
    status_id: [''],
    artifact_uri: ['', [Validators.required, Validators.maxLength(2048), validArtifactUri]],
    checksum: ['', Validators.pattern(/^[a-f0-9]{64}$/)],
    dataset_usages: this.fb.array<UsageGroup>([], { validators: [validDatasetUsages] }),
  });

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
    this.loadStatuses();
  }

  loadStatuses(): void {
    this.statusState.set('loading');
    this.modelService.listCatalog('model_status', false).subscribe({
      next: (statuses) => {
        this.statusOptions.set(statuses);
        this.statusState.set('ready');
      },
      error: () => this.statusState.set('error'),
    });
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

    if (control.hasError('maxlength')) {
      if (field === 'algorithm') {
        return 'El algoritmo puede tener como máximo 160 caracteres.';
      }
      return field === 'version_label'
        ? 'La etiqueta puede tener como máximo 100 caracteres.'
        : 'La referencia supera la longitud permitida.';
    }

    if (control.hasError('invalidArtifactUri')) {
      return 'Introduce una referencia HTTPS o s3:// válida.';
    }

    if (control.hasError('pattern')) {
      return 'Introduce un SHA-256 de 64 caracteres hexadecimales en minúsculas.';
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
    if (this.saving() || this.loadState() !== 'ready' || this.statusState() !== 'ready') {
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
      version_label: value.version_label.trim(),
      artifact_uri: value.artifact_uri,
      dataset_usages: value.dataset_usages.map((usage) => ({
        dataset_version_id: usage.dataset_version_id,
        usage_type: usage.usage_type,
      })),
    };

    if (value.checksum) {
      payload.checksum = value.checksum;
    }
    if (value.algorithm.trim()) {
      payload.algorithm = value.algorithm.trim();
    }
    if (value.status_id) {
      payload.status_id = value.status_id;
    }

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
        '/version_label': problem?.detail || 'La etiqueta de versión ya existe para este modelo.',
      });

      this.submitError.set('La etiqueta de versión debe ser única.');
      return;
    }

    if (response.status === 400 || response.status === 422) {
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
