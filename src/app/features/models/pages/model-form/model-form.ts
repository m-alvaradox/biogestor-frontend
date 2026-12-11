import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { readFormProblem } from '../../../../shared/utils/form-problem';

import { DatasetOwner } from '../../../datasets/models/dataset';
import { UserService } from '../../../users/services/user';
import {
  MlModel,
  MlModelCategory,
  MlModelCreatePayload,
  MlModelUpdatePayload,
  ModelCatalogEntry,
} from '../../models/ml-model';
import { ML_MODEL_CATEGORY_LABELS } from '../../models/ml-model-labels';
import { MlModelService } from '../../services/ml-model';
import { QuickCatalogEntry } from '../../components/quick-catalog-entry/quick-catalog-entry';

type FieldName =
  'name' | 'slug' | 'type_id' | 'subtype_id' | 'category' | 'description' | 'owner_id';

type LoadState = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}

@Component({
  selector: 'app-model-form',
  imports: [ReactiveFormsModule, RouterLink, QuickCatalogEntry],
  templateUrl: './model-form.html',
  styleUrl: './model-form.scss',
})
export class ModelForm implements OnInit {
  private readonly modelService = inject(MlModelService);
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly id = input<string>();

  readonly isEdit = computed(() => this.id() !== undefined);
  readonly model = signal<MlModel | null>(null);
  readonly loadState = signal<LoadState>('idle');

  readonly saving = signal(false);
  readonly submitError = signal('');
  readonly serverErrors = signal<Partial<Record<FieldName, string>>>({});

  readonly owners = signal<DatasetOwner[]>([]);
  readonly ownersState = signal<'loading' | 'ready' | 'error'>('loading');

  private readonly types = signal<ModelCatalogEntry[]>([]);
  private readonly subtypes = signal<ModelCatalogEntry[]>([]);
  readonly catalogState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly selectedType = signal('');
  readonly typeOptions = computed(() =>
    this.types().filter((entry) => entry.is_active || entry.id === this.model()?.type_id),
  );
  readonly subtypeOptions = computed(() =>
    this.subtypes().filter(
      (entry) =>
        entry.parent_id === this.selectedType() &&
        (entry.is_active || entry.id === this.model()?.subtype_id),
    ),
  );
  readonly categoryOptions = Object.entries(ML_MODEL_CATEGORY_LABELS);

  readonly cancelLink = computed(() => (this.isEdit() ? ['/models', this.id()] : ['/models']));

  readonly form = this.fb.group({
    name: ['', [Validators.required, notBlank, Validators.maxLength(160)]],
    slug: [
      '',
      [
        Validators.required,
        Validators.maxLength(80),
        Validators.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      ],
    ],
    type_id: ['', Validators.required],
    subtype_id: [''],
    category: ['' as MlModelCategory | ''],
    description: ['', Validators.maxLength(2000)],
    owner_id: [{ value: null as number | null, disabled: true }],
  });

  constructor() {
    this.form.controls.type_id.valueChanges.subscribe((typeId) => {
      if (typeId !== this.selectedType()) {
        this.selectedType.set(typeId);
        this.form.controls.subtype_id.setValue('');
      }
    });
    this.form.valueChanges.subscribe(() => {
      if (Object.keys(this.serverErrors()).length > 0) {
        this.serverErrors.set({});
      }
    });
  }

  ngOnInit(): void {
    this.loadOwners();
    this.loadCatalog();

    if (this.isEdit()) {
      this.form.controls.slug.disable();
      this.loadModel();
    }
  }

  loadCatalog(): void {
    this.catalogState.set('loading');
    forkJoin({
      types: this.modelService.listCatalog('model_type'),
      subtypes: this.modelService.listCatalog('model_subtype'),
    }).subscribe({
      next: ({ types, subtypes }) => {
        this.types.set(types);
        this.subtypes.set(subtypes);
        this.catalogState.set('ready');
      },
      error: () => this.catalogState.set('error'),
    });
  }

  selectNewType(entry: ModelCatalogEntry): void {
    this.types.update((entries) => [...entries, entry]);
    this.form.controls.type_id.setValue(entry.id);
  }

  selectNewSubtype(entry: ModelCatalogEntry): void {
    this.subtypes.update((entries) => [...entries, entry]);
    if (entry.parent_id === this.selectedType()) {
      this.form.controls.subtype_id.setValue(entry.id);
    }
  }

  loadOwners(): void {
    this.ownersState.set('loading');
    this.form.controls.owner_id.disable();

    this.userService.list().subscribe({
      next: (owners) => {
        this.owners.set(owners);
        this.ownersState.set('ready');
        if (!this.saving()) {
          this.form.controls.owner_id.enable({ emitEvent: false });
        }
      },
      error: () => {
        this.ownersState.set('error');
      },
    });
  }

  loadModel(): void {
    const id = this.id();

    if (!id) {
      return;
    }

    this.loadState.set('loading');

    this.modelService.get(id).subscribe({
      next: (model) => {
        this.model.set(model);
        this.fillForm(model);
        this.loadState.set('ready');
      },
      error: (response: HttpErrorResponse) => {
        this.loadState.set(
          response.status === 404 || response.status === 400 ? 'not-found' : 'error',
        );
      },
    });
  }

  private fillForm(model: MlModel): void {
    this.form.patchValue({
      name: model.name,
      slug: model.slug,
      type_id: model.type_id ?? '',
      subtype_id: model.subtype_id ?? '',
      category: model.category ?? '',
      description: model.description ?? '',
      owner_id: model.owner_id ?? null,
    });

    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  errorFor(field: FieldName): string {
    const serverError = this.serverErrors()[field];

    if (serverError) {
      return serverError;
    }

    const control = this.form.controls[field];

    if (!control.invalid || !(control.touched || control.dirty)) {
      return '';
    }

    if (control.hasError('required')) {
      return 'Este campo es obligatorio.';
    }

    if (control.hasError('maxlength')) {
      return `Máximo ${control.getError('maxlength').requiredLength} caracteres.`;
    }

    if (control.hasError('pattern')) {
      return 'Utiliza minúsculas, números y guiones entre bloques.';
    }

    return 'Valor no válido.';
  }

  save(): void {
    if (this.saving() || this.catalogState() !== 'ready') {
      return;
    }

    if (this.isEdit() && this.loadState() !== 'ready') {
      return;
    }

    this.submitError.set('');
    this.serverErrors.set({});

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitError.set('Revisa los campos marcados antes de guardar.');
      return;
    }

    this.saving.set(true);

    const id = this.id();

    const request$ = id
      ? this.modelService.update(id, this.buildUpdatePayload())
      : this.modelService.create(this.buildCreatePayload());

    this.form.disable({ emitEvent: false });

    request$.subscribe({
      next: (model) => {
        this.restoreEditableControls();
        this.saving.set(false);
        void this.router.navigate(['/models', model.id]);
      },
      error: (response: HttpErrorResponse) => {
        this.restoreEditableControls();
        this.saving.set(false);
        this.handleError(response);
      },
    });
  }

  private restoreEditableControls(): void {
    this.form.enable({ emitEvent: false });

    if (this.isEdit()) {
      this.form.controls.slug.disable({ emitEvent: false });
    }

    if (this.ownersState() !== 'ready') {
      this.form.controls.owner_id.disable({ emitEvent: false });
    }
  }

  private buildCreatePayload(): MlModelCreatePayload {
    const value = this.form.getRawValue();

    const payload: MlModelCreatePayload = {
      name: value.name.trim(),
      slug: value.slug,
      type_id: value.type_id,
    };

    if (value.subtype_id) {
      payload.subtype_id = value.subtype_id;
    }

    if (value.category) {
      payload.category = value.category;
    }

    if (value.description.trim()) {
      payload.description = value.description.trim();
    }

    if (this.ownersState() === 'ready' && value.owner_id !== null) {
      payload.owner_id = value.owner_id;
    }

    return payload;
  }

  private buildUpdatePayload(): MlModelUpdatePayload {
    const value = this.form.getRawValue();
    const controls = this.form.controls;

    const payload: MlModelUpdatePayload = {
      name: value.name.trim(),
    };

    const original = this.model();
    if (value.type_id !== original?.type_id) {
      payload.type_id = value.type_id;
    }

    const subtypeId = value.subtype_id || null;
    if (subtypeId !== (original?.subtype_id ?? null)) {
      payload.subtype_id = subtypeId;
    }

    if (controls.category.dirty) {
      payload.category = value.category || null;
    }

    if (controls.description.dirty) {
      payload.description = value.description.trim() || null;
    }

    if (this.ownersState() === 'ready' && controls.owner_id.dirty) {
      payload.owner_id = value.owner_id;
    }

    return payload;
  }

  private handleError(response: HttpErrorResponse): void {
    const problem = readFormProblem(response.error);

    if (response.status === 409) {
      this.serverErrors.set({
        slug: 'Ya existe un modelo con este identificador.',
      });

      this.submitError.set('El identificador del modelo debe ser único.');
      return;
    }

    if (response.status === 400 || response.status === 422) {
      const errors: Partial<Record<FieldName, string>> = {};

      for (const [pointer, message] of Object.entries(problem.fields)) {
        const field = pointer.replace(/^\//, '') as FieldName;

        if (Object.hasOwn(this.form.controls, field)) {
          errors[field] = message;
        }
      }

      this.serverErrors.set(errors);
      this.submitError.set(problem.fields[''] || problem.detail || 'Revisa los campos indicados.');
      return;
    }

    if (response.status === 403) {
      this.submitError.set('Tu perfil no tiene permiso para guardar modelos.');
      return;
    }

    if (response.status === 404) {
      this.submitError.set('El modelo solicitado ya no está disponible.');
      return;
    }

    this.submitError.set('No se pudo guardar el modelo. Inténtalo nuevamente.');
  }
}
