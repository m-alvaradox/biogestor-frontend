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
import { DATASET_STATUS_LABELS, DATASET_TYPE_LABELS } from '../../models/dataset-labels';
import {
  DatasetCreatePayload,
  DatasetDetail,
  DatasetMetadata,
  DatasetMetadataValue,
  DatasetOwner,
  DatasetStatus,
  DatasetType,
  DatasetUpdatePayload,
} from '../../models/dataset';
import { DatasetService } from '../../services/dataset';
import { UserService } from '../../../users/services/user';

type FieldName = 'name' | 'type' | 'status' | 'description' | 'owner' | 'storage_uri';

type LoadState = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

type MetadataValueType = 'string' | 'number' | 'boolean' | 'list' | 'object' | 'null';

type MetadataFieldGroup = FormGroup<{
  key: FormControl<string>;
  value_type: FormControl<MetadataValueType>;
  value: FormControl<string>;
}>;

function textOrNull(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function metadataValueType(value: DatasetMetadataValue): MetadataValueType {
  if (value === null) {
    return 'null';
  }
  if (Array.isArray(value)) {
    return 'list';
  }
  if (typeof value === 'object') {
    return 'object';
  }
  if (typeof value === 'number') {
    return 'number';
  }
  if (typeof value === 'boolean') {
    return 'boolean';
  }
  return 'string';
}

function metadataValueInput(value: DatasetMetadataValue): string {
  if (value === null) {
    return '';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function metadataValuesEqual(left: DatasetMetadata, right: DatasetMetadata): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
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
  readonly metadataApiError = signal('');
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
    storage_uri: string | null;
    metadata: DatasetMetadata;
  } | null = null;

  private readonly validStorageUri = (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as string | null;
    if (value === null || value === '' || classifyExternalReference(value) !== 'invalid') {
      return null;
    }
    if (this.isEdit() && this.initialValues?.storage_uri === value) {
      return null;
    }
    return { invalidStorageUri: true };
  };

  readonly metadataFields = this.fb.array<MetadataFieldGroup>([]);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    type: ['' as DatasetType | '', Validators.required],
    status: ['active' as DatasetStatus | ''],
    description: [''],
    owner: [{ value: null as number | null, disabled: true }],
    storage_uri: this.fb.control<string | null>('', [
      Validators.maxLength(2048),
      this.validStorageUri,
    ]),
    metadata_fields: this.metadataFields,
  });

  constructor() {
    this.metadataFields.addValidators(() =>
      this.metadataFields.controls.some((_, index) => this.metadataFieldIssue(index))
        ? { metadataFields: true }
        : null,
    );

    this.loadOwners();

    this.form.valueChanges.subscribe(() => {
      if (Object.keys(this.serverErrors()).length > 0) {
        this.serverErrors.set({});
      }
      this.metadataApiError.set('');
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
    if (control.hasError('invalidStorageUri')) {
      return 'Introduce una referencia HTTPS o s3:// válida.';
    }
    return 'Valor no válido.';
  }

  save(): void {
    if (this.saving() || (this.isEdit() && this.datasetId() === null)) {
      return;
    }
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
    if (value.storage_uri !== initial.storage_uri) {
      payload.storage_uri =
        value.storage_uri === '' || value.storage_uri === null ? null : value.storage_uri;
    }
    const metadata = this.buildMetadata();
    if (!metadataValuesEqual(metadata, initial.metadata)) {
      payload.metadata = metadata;
    }

    return payload;
  }

  private fillForm(dataset: DatasetDetail): void {
    const controls = this.form.controls;
    const description = dataset.description ?? '';
    const storageUri =
      dataset.storage_uri !== undefined ? dataset.storage_uri : dataset.storage.s3_uri;
    const metadata = dataset.metadata ?? {};

    this.initialValues = {
      name: dataset.name,
      type: dataset.type,
      status: dataset.status || '',
      description,
      owner: dataset.owner?.id ?? null,
      storage_uri: storageUri,
      metadata,
    };

    this.form.patchValue({
      name: dataset.name,
      type: dataset.type,
      status: dataset.status || '',
      description,
      storage_uri: storageUri,
    });
    controls.owner.setValue(dataset.owner?.id ?? null);
    this.metadataFields.clear();
    for (const [key, value] of Object.entries(metadata)) {
      this.metadataFields.push(this.createMetadataField(key, value));
    }

    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  private buildPayload(): DatasetCreatePayload {
    const value = this.form.getRawValue();

    const payload: DatasetCreatePayload = {
      name: value.name.trim(),
      type: value.type as DatasetType,
      status: value.status as DatasetStatus,
      description: textOrNull(value.description),
      owner: value.owner,
      storage_uri:
        value.storage_uri === '' || value.storage_uri === null ? null : value.storage_uri,
    };

    if (this.metadataFields.length > 0) {
      payload.metadata = this.buildMetadata();
    }

    return payload;
  }

  addMetadataField(): void {
    this.metadataFields.push(this.createMetadataField());
  }

  removeMetadataField(index: number): void {
    this.metadataFields.removeAt(index);
  }

  metadataFieldError(index: number): string {
    const row = this.metadataFields.at(index);
    return row.touched || row.dirty ? this.metadataFieldIssue(index) : '';
  }

  private createMetadataField(key = '', value: DatasetMetadataValue = ''): MetadataFieldGroup {
    const valueType = metadataValueType(value);
    return this.fb.group({
      key: [key],
      value_type: [valueType],
      value: [metadataValueInput(value)],
    });
  }

  private metadataFieldIssue(index: number): string {
    const rows = this.metadataFields.getRawValue();
    const key = rows[index]?.key ?? '';
    const value = rows[index]?.value.trim() ?? '';
    const valueType = rows[index]?.value_type;

    if (key.trim() === '') {
      return 'Indica el nombre del campo.';
    }
    if (rows.findIndex((item) => item.key === key) !== index) {
      return 'Este nombre ya está en la lista.';
    }

    if (valueType === 'number') {
      const number = Number(value);
      return value !== '' && Number.isFinite(number) ? '' : 'Introduce un número válido.';
    }
    if (valueType === 'boolean') {
      return value === 'true' || value === 'false' ? '' : 'Selecciona verdadero o falso.';
    }
    if (valueType === 'list' || valueType === 'object') {
      try {
        const parsed = JSON.parse(value);
        if (valueType === 'list' && Array.isArray(parsed)) {
          return '';
        }
        if (
          valueType === 'object' &&
          parsed !== null &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed)
        ) {
          return '';
        }
      } catch {
        return 'Introduce JSON válido.';
      }
      return valueType === 'list' ? 'Introduce una lista JSON.' : 'Introduce un objeto JSON.';
    }
    return '';
  }

  private buildMetadata(): DatasetMetadata {
    const entries: [string, DatasetMetadataValue][] = [];

    for (const row of this.metadataFields.getRawValue()) {
      switch (row.value_type) {
        case 'number':
          entries.push([row.key, Number(row.value)]);
          break;
        case 'boolean':
          entries.push([row.key, row.value === 'true']);
          break;
        case 'list':
        case 'object':
          entries.push([row.key, JSON.parse(row.value) as DatasetMetadataValue]);
          break;
        case 'null':
          entries.push([row.key, null]);
          break;
        default:
          entries.push([row.key, row.value]);
      }
    }

    return Object.fromEntries(entries) as DatasetMetadata;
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
        if (key === 'metadata') {
          this.metadataApiError.set(message);
        } else if (key === 'storage' && typeof messages === 'object' && !Array.isArray(messages)) {
          collect(messages as Record<string, unknown>, true);
        } else if (key === 's3_uri' && nested) {
          fieldErrors.storage_uri = message;
        } else if (key in this.form.controls) {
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
