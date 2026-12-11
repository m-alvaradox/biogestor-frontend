import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DATASET_STATUS_LABELS, DATASET_TYPE_LABELS } from '../../models/dataset-labels';
import {
  DatasetCreatePayload,
  DatasetDetail,
  DatasetOwner,
  DatasetStatus,
  DatasetType,
  DatasetUpdatePayload,
} from '../../models/dataset';
import { DatasetService } from '../../services/dataset';
import { UserService } from '../../../users/services/user';

type FieldName = 'name' | 'type' | 'status' | 'description' | 'owner' | 's3_uri';

type LoadState = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-dataset-form',
  styleUrl: './dataset-form.scss',
  templateUrl: './dataset-form.html',
})
export class DatasetForm implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly id = input<string>();

  readonly typeOptions = Object.entries(DATASET_TYPE_LABELS) as [DatasetType, string][];
  readonly statusOptions = Object.entries(DATASET_STATUS_LABELS) as [DatasetStatus, string][];

  readonly saving = signal(false);
  readonly submitError = signal('');
  readonly serverErrors = signal<Partial<Record<FieldName, string>>>({});
  readonly owners = signal<DatasetOwner[]>([]);
  readonly ownersState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly loadState = signal<LoadState>('idle');
  readonly datasetId = signal<number | null>(null);
  readonly datasetName = signal('');
  readonly isEdit = computed(() => this.id() !== undefined);
  readonly cancelLink = computed(() =>
    this.datasetId() === null ? ['/datasets'] : ['/datasets', this.datasetId()],
  );

  private initialValues: {
    name: string;
    type: DatasetType;
    status: DatasetStatus | '';
    description: string;
    owner: number | null;
    s3_uri: string;
  } | null = null;

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    type: ['' as DatasetType | '', Validators.required],
    status: ['active' as DatasetStatus | ''],
    description: [''],
    owner: [{ value: null as number | null, disabled: true }],
    s3_uri: ['', Validators.maxLength(1024)],
  });

  constructor() {
    this.loadOwners();

    this.form.valueChanges.subscribe(() => {
      if (Object.keys(this.serverErrors()).length > 0) {
        this.serverErrors.set({});
      }
    });
  }

  ngOnInit(): void {
    if (this.isEdit()) {
      this.loadDataset();
    }
  }

  loadDataset(): void {
    const id = Number(this.id());

    if (!Number.isInteger(id) || id <= 0) {
      this.loadState.set('not-found');
      return;
    }

    this.loadState.set('loading');

    this.datasetService.get(id).subscribe({
      next: (dataset) => {
        this.fillForm(dataset);
        this.datasetId.set(id);
        this.datasetName.set(dataset.name);
        this.loadState.set('ready');
      },
      error: (response: HttpErrorResponse) => {
        this.loadState.set(response.status === 404 ? 'not-found' : 'error');
      },
    });
  }

  errorFor(field: FieldName): string {
    const control = this.form.controls[field];
    const serverError = this.serverErrors()[field];

    if (serverError) {
      return serverError;
    }
    if (!control.invalid || !(control.touched || control.dirty)) {
      return '';
    }
    if (control.hasError('required')) {
      return 'Este campo es obligatorio.';
    }
    if (control.hasError('maxlength')) {
      return `Máximo ${control.getError('maxlength').requiredLength} caracteres.`;
    }
    return 'Valor no válido.';
  }

  save(): void {
    this.submitError.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitError.set('Revisa los campos marcados antes de guardar.');
      return;
    }

    this.saving.set(true);

    const id = this.datasetId();
    const onError = (error: HttpErrorResponse) => {
      this.saving.set(false);
      this.handleError(error);
    };

    if (id === null) {
      this.datasetService.create(this.buildPayload()).subscribe({
        next: (dataset) => {
          this.saving.set(false);
          void this.router.navigate(['/datasets', dataset.id], {
            state: { createdDataset: dataset.name },
          });
        },
        error: onError,
      });
      return;
    }

    this.datasetService.update(id, this.buildUpdatePayload()).subscribe({
      next: (dataset) => {
        this.saving.set(false);
        void this.router.navigate(['/datasets', id], {
          state: { updatedDataset: dataset.name },
        });
      },
      error: onError,
    });
  }

  private buildUpdatePayload(): DatasetUpdatePayload {
    const initial = this.initialValues;

    if (!initial) {
      return {};
    }

    const value = this.form.getRawValue();
    const payload: DatasetUpdatePayload = {};

    if (value.name.trim() !== initial.name) {
      payload.name = value.name.trim();
    }
    if (value.type !== initial.type) {
      payload.type = value.type as DatasetType;
    }
    if (value.status !== initial.status) {
      payload.status = value.status as DatasetStatus;
    }
    if (value.description !== initial.description) {
      payload.description = textOrNull(value.description);
    }
    if (value.owner !== initial.owner) {
      payload.owner = value.owner;
    }
    if (value.s3_uri !== initial.s3_uri) {
      payload.storage = { s3_uri: textOrNull(value.s3_uri) };
    }

    return payload;
  }

  private fillForm(dataset: DatasetDetail): void {
    const controls = this.form.controls;
    const description = dataset.description ?? '';
    const s3Uri = dataset.storage.s3_uri ?? '';

    this.form.patchValue({
      name: dataset.name,
      type: dataset.type,
      status: dataset.status || '',
      description,
      s3_uri: s3Uri,
    });
    controls.owner.setValue(dataset.owner?.id ?? null);

    this.initialValues = {
      name: dataset.name,
      type: dataset.type,
      status: dataset.status || '',
      description,
      owner: dataset.owner?.id ?? null,
      s3_uri: s3Uri,
    };

    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  private buildPayload(): DatasetCreatePayload {
    const value = this.form.getRawValue();

    return {
      name: value.name.trim(),
      type: value.type as DatasetType,
      status: value.status as DatasetStatus,
      description: textOrNull(value.description),
      owner: value.owner,
      storage: {
        s3_uri: textOrNull(value.s3_uri),
      },
    };
  }

  private loadOwners(): void {
    this.userService.list().subscribe({
      next: (owners) => {
        this.owners.set(owners);
        this.ownersState.set('ready');
        this.form.controls.owner.enable();
      },
      error: () => this.ownersState.set('error'),
    });
  }

  private handleError(error: HttpErrorResponse): void {
    if (error.status === 404 && this.isEdit()) {
      this.submitError.set('El dataset ya no existe. Pudo haber sido eliminado.');
      return;
    }
    if (error.status !== 400 || typeof error.error !== 'object' || error.error === null) {
      this.submitError.set(
        this.isEdit()
          ? 'No se pudieron guardar los cambios. Inténtalo de nuevo más tarde.'
          : 'No se pudo registrar el dataset. Inténtalo de nuevo más tarde.',
      );
      return;
    }

    const body = error.error as Record<string, unknown>;
    const fieldErrors: Partial<Record<FieldName, string>> = {};
    const generalErrors: string[] = [];

    const collect = (source: Record<string, unknown>, nested: boolean) => {
      for (const [key, messages] of Object.entries(source)) {
        const message = Array.isArray(messages) ? `${messages[0]}` : `${messages}`;
        if (key === 'storage' && typeof messages === 'object' && !Array.isArray(messages)) {
          collect(messages as Record<string, unknown>, true);
        } else if (key in this.form.controls && nested === (key === 's3_uri')) {
          fieldErrors[key as FieldName] = message;
        } else {
          generalErrors.push(message);
        }
      }
    };

    collect(body, false);
    this.serverErrors.set(fieldErrors);
    this.submitError.set(
      generalErrors.length > 0 ? generalErrors.join(' ') : 'Revisa los campos marcados.',
    );
  }
}
