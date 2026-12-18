import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, finalize, forkJoin, map, of, startWith, switchMap } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { SUPERUSER } from '../../core/auth/permissions';
import { HasPermission } from '../../shared/directives/has-permission';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { readFormProblem } from '../../shared/utils/form-problem';
import { CATEGORIES, Category, Label, Organization, SettingsApi } from './settings-api';

function errorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  const { detail, fields } = readFormProblem(error.error);
  return Object.values(fields).join(' ') || detail || fallback;
}

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, HasPermission, ConfirmDialog],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  private readonly api = inject(SettingsApi);
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);
  private readonly forms = inject(FormBuilder).nonNullable;

  readonly admin = SUPERUSER;
  readonly categories = Object.entries(CATEGORIES);
  readonly category = signal<Category>('dataset_type');
  readonly parent = signal('');
  readonly includeInactive = signal(true);
  readonly isSubtype = computed(() => this.category() === 'model_subtype');
  private readonly catalogRevision = signal(0);
  readonly labels = signal<Label[]>([]);
  readonly types = signal<Label[]>([]);
  readonly catalogLoading = signal(true);
  readonly catalogError = signal('');
  readonly catalogSuccess = signal('');
  readonly parentNames = computed(() => new Map(this.types().map((type) => [type.id, type.name])));

  readonly organization = signal<Organization | null>(null);
  readonly organizationLoading = signal(false);
  readonly organizationSaving = signal(false);
  readonly organizationError = signal('');
  readonly organizationSuccess = signal('');
  readonly organizationForm = this.forms.group({
    name: ['', [Validators.required, Validators.maxLength(150), Validators.pattern(/\S/)]],
  });
  readonly organizationName = this.organizationForm.controls.name;

  readonly editorOpen = signal(false);
  readonly editing = signal<Label | null>(null);
  readonly saving = signal(false);
  readonly editorError = signal('');
  readonly labelForm = this.forms.group({
    name: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
    parent_id: '',
    sort_order: [
      0,
      [
        Validators.required,
        Validators.pattern(/^-?\d+$/),
        Validators.min(-2147483648),
        Validators.max(2147483647),
      ],
    ],
    is_active: true,
  });
  readonly parentOptions = computed(() =>
    this.types().filter((type) => type.is_active || type.id === this.editing()?.parent_id),
  );
  readonly toDelete = signal<Label | null>(null);
  readonly deleting = signal(false);
  readonly deleteError = signal('');

  constructor() {
    this.loadOrganization();
    const query = computed(() => ({
      category: this.category(),
      parent: this.parent(),
      includeInactive: this.includeInactive(),
      revision: this.catalogRevision(),
    }));
    toObservable(query)
      .pipe(
        switchMap(({ category, parent, includeInactive }) =>
          forkJoin({
            labels: this.api.labels(category, includeInactive, parent),
            types: category === 'model_subtype' ? this.api.labels('model_type', true) : of([]),
          }).pipe(
            map(({ labels, types }) => ({ labels, types, loading: false, error: '' })),
            catchError((error: unknown) =>
              of({
                labels: [],
                types: [],
                loading: false,
                error: errorMessage(error, 'No se pudieron cargar las etiquetas.'),
              }),
            ),
            startWith({ labels: [], types: this.types(), loading: true, error: '' }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ labels, types, loading, error }) => {
        this.labels.set(labels);
        this.types.set(types);
        this.catalogLoading.set(loading);
        this.catalogError.set(error);
      });
  }

  loadOrganization(): void {
    if (this.organizationLoading()) return;
    this.organizationLoading.set(true);
    this.organizationError.set('');
    this.api
      .organization()
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.organizationLoading.set(false)),
      )
      .subscribe({
        next: (organization) => this.setOrganization(organization),
        error: (error: unknown) =>
          this.organizationError.set(errorMessage(error, 'No se pudo cargar la organización.')),
      });
  }

  saveOrganization(): void {
    if (!this.auth.allows(this.admin) || !this.organization() || this.organizationSaving()) return;
    this.organizationName.markAsTouched();
    if (this.organizationName.invalid) return;
    this.organizationSaving.set(true);
    this.organizationError.set('');
    this.organizationSuccess.set('');
    this.api
      .renameOrganization(this.organizationName.value.trim())
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.organizationSaving.set(false)),
      )
      .subscribe({
        next: (organization) => {
          this.setOrganization(organization);
          this.organizationSuccess.set('Organización actualizada.');
        },
        error: (error: unknown) =>
          this.organizationError.set(errorMessage(error, 'No se pudo guardar la organización.')),
      });
  }

  changeCategory(category: string): void {
    if (!Object.hasOwn(CATEGORIES, category)) return;
    this.parent.set('');
    this.category.set(category as Category);
    this.catalogSuccess.set('');
    this.editorOpen.set(false);
  }

  reloadCatalog(): void {
    this.catalogRevision.update((value) => value + 1);
  }

  openEditor(label: Label | null = null): void {
    if (!this.auth.allows(this.admin)) return;
    this.editing.set(label);
    const parent = this.types().find((type) => type.id === this.parent() && type.is_active);
    this.labelForm.reset({
      name: label?.name ?? '',
      parent_id: label?.parent_id ?? parent?.id ?? '',
      sort_order: label?.sort_order ?? 0,
      is_active: label?.is_active ?? true,
    });
    this.editorError.set('');
    this.catalogSuccess.set('');
    this.editorOpen.set(true);
  }

  saveLabel(): void {
    if (!this.auth.allows(this.admin) || !this.editorOpen() || this.saving()) return;
    this.labelForm.markAllAsTouched();
    const { name, parent_id, is_active, sort_order } = this.labelForm.getRawValue();
    if (this.labelForm.invalid || (this.isSubtype() && !parent_id)) return;
    const label = this.editing();
    const trimmed = name.trim();
    const changes = {
      ...(trimmed !== label?.name ? { name: trimmed } : {}),
      ...(sort_order !== label?.sort_order ? { sort_order } : {}),
      ...(is_active !== label?.is_active ? { is_active } : {}),
      ...(this.isSubtype() && parent_id !== label?.parent_id ? { parent_id } : {}),
    };
    if (label && !Object.keys(changes).length) {
      this.editorOpen.set(false);
      return;
    }
    this.saving.set(true);
    this.editorError.set('');
    const request = label
      ? this.api.updateLabel(label, changes)
      : this.api.createLabel(this.category(), trimmed, parent_id);
    request
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => {
          this.editorOpen.set(false);
          this.catalogSuccess.set(label ? 'Etiqueta actualizada.' : 'Etiqueta creada.');
          this.reloadCatalog();
        },
        error: (error: unknown) =>
          this.editorError.set(errorMessage(error, 'No se pudo guardar la etiqueta.')),
      });
  }

  confirmDelete(): void {
    const label = this.toDelete();
    if (!this.auth.allows(this.admin) || !label || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set('');
    this.api
      .deleteLabel(label)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.deleting.set(false)),
      )
      .subscribe({
        next: () => {
          this.toDelete.set(null);
          this.catalogSuccess.set('Etiqueta eliminada.');
          this.reloadCatalog();
        },
        error: (error: unknown) =>
          this.deleteError.set(errorMessage(error, 'No se pudo eliminar la etiqueta.')),
      });
  }

  private setOrganization(organization: Organization): void {
    this.organization.set(organization);
    this.organizationName.reset(organization.name);
  }
}
