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
import { forkJoin } from 'rxjs';
import { classifyExternalReference } from '../../../../shared/utils/external-reference';
import { DATASET_STATUS_LABELS, DATASET_TYPE_LABELS } from '../../models/dataset-labels';
import {
  DatasetCreatePayload,
  DatasetDetail,
  DatasetMetadata,
  DatasetMetadataTypes,
  DatasetMetadataValue,
  DatasetOwner,
  DatasetStatus,
  DatasetTemporalMetadataType,
  DatasetType,
  DatasetUpdatePayload,
} from '../../models/dataset';
import { DatasetService } from '../../services/dataset';
import { UserService } from '../../../users/services/user';
import { QuickCatalogEntry } from '../../../models/components/quick-catalog-entry/quick-catalog-entry';
import { MlModelService } from '../../../models/services/ml-model';
import { ModelCatalogEntry } from '../../../models/models/ml-model';

type FieldName = 'name' | 'type' | 'status' | 'description' | 'owner' | 'storage_uri';

type LoadState = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

type MetadataValueType =
  'string' | 'number' | 'boolean' | 'list' | 'object' | 'null' | DatasetTemporalMetadataType;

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

function metadataValuesEqual(
  left: DatasetMetadata | DatasetMetadataTypes,
  right: DatasetMetadata | DatasetMetadataTypes,
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isTemporalMetadataType(type: MetadataValueType): type is DatasetTemporalMetadataType {
  return type === 'date' || type === 'datetime';
}

function validMetadataDate(value: string): boolean {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validMetadataDateTime(value: string): boolean {
  return (
    validMetadataDate(value.slice(0, 10)) &&
    /^.{10}T(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9](?:\.[0-9]{1,6})?)?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])$/.test(
      value,
    )
  );
}

@Component({
  imports: [ReactiveFormsModule, RouterLink, QuickCatalogEntry],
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

  private readonly catalogService = inject(MlModelService);
  private readonly types = signal<ModelCatalogEntry[]>([]);
  private readonly statuses = signal<ModelCatalogEntry[]>([]);
  private readonly historicalLabels = signal({ type: '', status: '' });
  readonly catalogState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly typeOptions = computed(() =>
    this.types().filter(
      (entry) => entry.is_active || this.labelValue(entry) === this.historicalLabels().type,
    ),
  );
  readonly statusOptions = computed(() =>
    this.statuses().filter(
      (entry) => entry.is_active || this.labelValue(entry) === this.historicalLabels().status,
    ),
  );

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
    type: string;
    status: string;
    description: string;
    owner: number | null;
    storage_uri: string | null;
    metadata: DatasetMetadata;
    metadata_types: DatasetMetadataTypes;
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
    type: ['', Validators.required],
    status: ['active'],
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
    this.loadCatalog();
    if (this.isEdit()) {
      this.loadDataset();
    }
  }

  labelValue(entry: ModelCatalogEntry): string {
    return entry.legacy_code ?? entry.id;
  }

  loadCatalog(): void {
    this.catalogState.set('loading');
    forkJoin({
      types: this.catalogService.listCatalog('dataset_type'),
      statuses: this.catalogService.listCatalog('dataset_status'),
    }).subscribe({
      next: ({ types, statuses }) => {
        this.types.set(types);
        this.statuses.set(statuses);
        if (
          !this.isEdit() &&
          !statuses.some((entry) => entry.is_active && entry.legacy_code === 'active')
        ) {
          this.form.controls.status.setValue('');
        }
        this.catalogState.set('ready');
      },
      error: () => this.catalogState.set('error'),
    });
  }

  selectNewType(entry: ModelCatalogEntry): void {
    this.types.update((entries) => [...entries, entry]);
    this.form.controls.type.setValue(entry.id);
  }

  selectNewStatus(entry: ModelCatalogEntry): void {
    this.statuses.update((entries) => [...entries, entry]);
    this.form.controls.status.setValue(entry.id);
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
    if (
      this.saving() ||
      this.catalogState() !== 'ready' ||
      (this.isEdit() && this.datasetId() === null)
    ) {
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
      this.assignType(payload, value.type);
    }
    if (value.status !== initial.status) {
      this.assignStatus(payload, value.status);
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
    const metadataTypes = this.buildMetadataTypes();
    if (!metadataValuesEqual(metadataTypes, initial.metadata_types)) {
      payload.metadata_types = metadataTypes;
    }

    return payload;
  }

  private fillForm(dataset: DatasetDetail): void {
    const controls = this.form.controls;
    const description = dataset.description ?? '';
    const storageUri =
      dataset.storage_uri !== undefined ? dataset.storage_uri : dataset.storage.s3_uri;
    const metadata = dataset.metadata ?? {};
    const metadataTypes = dataset.metadata_types ?? {};
    const type = dataset.type ?? dataset.type_id ?? '';
    const status = dataset.status || dataset.status_id || '';
    this.historicalLabels.set({ type, status });

    this.initialValues = {
      name: dataset.name,
      type,
      status,
      description,
      owner: dataset.owner?.id ?? null,
      storage_uri: storageUri,
      metadata,
      metadata_types: metadataTypes,
    };

    this.form.patchValue({
      name: dataset.name,
      type,
      status,
      description,
      storage_uri: storageUri,
    });
    controls.owner.setValue(dataset.owner?.id ?? null);
    this.metadataFields.clear();
    for (const [key, value] of Object.entries(metadata)) {
      const type = Object.hasOwn(metadataTypes, key) ? metadataTypes[key] : undefined;
      this.metadataFields.push(this.createMetadataField(key, value, type));
    }

    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  private buildPayload(): DatasetCreatePayload {
    const value = this.form.getRawValue();

    const payload: DatasetCreatePayload = {
      name: value.name.trim(),
      description: textOrNull(value.description),
      owner: value.owner,
      storage_uri:
        value.storage_uri === '' || value.storage_uri === null ? null : value.storage_uri,
    };
    this.assignType(payload, value.type);
    this.assignStatus(payload, value.status);

    if (this.metadataFields.length > 0) {
      payload.metadata = this.buildMetadata();
      const metadataTypes = this.buildMetadataTypes();
      if (Object.keys(metadataTypes).length > 0) {
        payload.metadata_types = metadataTypes;
      }
    }

    return payload;
  }

  private assignType(payload: DatasetUpdatePayload, value: string): void {
    if (Object.hasOwn(DATASET_TYPE_LABELS, value)) {
      payload.type = value as DatasetType;
    } else {
      payload.type_id = value;
    }
  }

  private assignStatus(payload: DatasetUpdatePayload, value: string): void {
    if (Object.hasOwn(DATASET_STATUS_LABELS, value)) {
      payload.status = value as DatasetStatus;
    } else {
      payload.status_id = value || null;
    }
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

  private createMetadataField(
    key = '',
    value: DatasetMetadataValue = '',
    type?: DatasetTemporalMetadataType,
  ): MetadataFieldGroup {
    return this.fb.group({
      key: [key],
      value_type: [type ?? metadataValueType(value)],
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
    if (valueType === 'date') {
      return validMetadataDate(value) ? '' : 'Introduce una fecha válida.';
    }
    if (valueType === 'datetime') {
      return validMetadataDateTime(value)
        ? ''
        : 'Introduce una fecha y hora ISO 8601 con desfase horario o Z.';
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
        case 'date':
        case 'datetime':
          entries.push([row.key, row.value.trim()]);
          break;
        default:
          entries.push([row.key, row.value]);
      }
    }

    return Object.fromEntries(entries) as DatasetMetadata;
  }

  private buildMetadataTypes(): DatasetMetadataTypes {
    const entries: [string, DatasetTemporalMetadataType][] = [];
    for (const { key, value_type } of this.metadataFields.getRawValue()) {
      if (isTemporalMetadataType(value_type)) {
        entries.push([key, value_type]);
      }
    }
    return Object.fromEntries(entries);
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
        if (key === 'metadata' || key === 'metadata_types') {
          this.metadataApiError.set(message);
        } else if (key === 'storage' && typeof messages === 'object' && !Array.isArray(messages)) {
          collect(messages as Record<string, unknown>, true);
        } else if (key === 's3_uri' && nested) {
          fieldErrors.storage_uri = message;
        } else if (key === 'type_id' || key === 'status_id') {
          fieldErrors[key === 'type_id' ? 'type' : 'status'] = message;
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
