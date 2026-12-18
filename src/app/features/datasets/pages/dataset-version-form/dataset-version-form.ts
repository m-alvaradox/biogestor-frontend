import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { readFormProblem } from '../../../../shared/utils/form-problem';
import {
  CHECKSUM_PATTERN,
  validVersionLabel,
  validVersionReference,
} from '../../../../shared/utils/version-form-validators';
import { DatasetDetail, DatasetVersionCreatePayload } from '../../models/dataset';
import { DatasetService } from '../../services/dataset';

type Field = keyof DatasetVersionCreatePayload;

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './dataset-version-form.html',
  styleUrl: '../dataset-form/dataset-form.scss',
})
export class DatasetVersionForm implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly id = input.required<string>();
  private readonly authService = inject(AuthService);
  readonly canRegister = computed(() => this.authService.allows('dataset_versions.create'));
  readonly cancelLink = computed(() => ['/datasets', this.id()]);
  readonly dataset = signal<DatasetDetail | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly submitError = signal('');
  readonly serverErrors = signal<Record<string, string>>({});

  readonly form = this.fb.group({
    version_label: ['', validVersionLabel],
    storage_uri: ['', [Validators.required, Validators.maxLength(2048), validVersionReference]],
    checksum: ['', Validators.pattern(CHECKSUM_PATTERN)],
  });

  constructor() {
    this.form.valueChanges.subscribe(() => this.serverErrors.set({}));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const id = Number(this.id());
    this.loading.set(false);
    if (!this.canRegister()) {
      this.loadError.set('Tu perfil no tiene permiso para registrar versiones de datasets.');
      return;
    }
    if (!/^[1-9]\d*$/.test(this.id()) || !Number.isSafeInteger(id)) {
      this.loadError.set('El dataset solicitado no existe.');
      return;
    }

    this.loading.set(true);
    this.loadError.set('');
    this.datasetService.get(id).subscribe({
      next: (dataset) => {
        this.dataset.set(dataset);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(
          error.status === 404
            ? 'El dataset solicitado no existe.'
            : 'No se pudo cargar el dataset.',
        );
        this.loading.set(false);
      },
    });
  }

  errorFor(field: Field): string {
    const serverError = this.serverErrors()[`/${field}`];
    if (serverError) {
      return serverError;
    }

    const control = this.form.controls[field];
    if (!control.touched && !control.dirty) {
      return '';
    }
    if (control.hasError('required')) {
      return 'Este campo es obligatorio.';
    }
    if (control.hasError('maxlength')) {
      return `Máximo ${control.getError('maxlength').requiredLength} caracteres.`;
    }
    if (control.hasError('invalidReference')) {
      return 'Introduce una referencia HTTPS o s3:// válida.';
    }
    if (control.hasError('pattern')) {
      return 'Introduce un SHA-256 de 64 caracteres hexadecimales en minúsculas.';
    }
    return control.hasError('invalidLabel') ? 'Introduce una etiqueta válida.' : '';
  }

  save(): void {
    const dataset = this.dataset();
    if (!dataset || !this.canRegister() || this.saving()) {
      return;
    }
    this.submitError.set('');
    this.serverErrors.set({});
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitError.set('Revisa los campos marcados antes de guardar.');
      return;
    }

    const { version_label, storage_uri, checksum } = this.form.getRawValue();
    const payload: DatasetVersionCreatePayload = {
      version_label: version_label.trim(),
      storage_uri,
    };
    if (checksum) {
      payload.checksum = checksum;
    }

    this.saving.set(true);
    this.form.disable({ emitEvent: false });
    this.datasetService.createVersion(dataset.id, payload).subscribe({
      next: (version) => {
        this.saving.set(false);
        this.form.enable({ emitEvent: false });
        void this.router.navigate(['/datasets', dataset.id], {
          state: { createdDatasetVersion: version.version_label ?? payload.version_label },
        });
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.form.enable({ emitEvent: false });
        const problem = readFormProblem(error.error);
        const message = problem.detail || 'No se pudo registrar la versión.';
        this.serverErrors.set(
          error.status === 409 ? { '/version_label': message } : problem.fields,
        );
        this.submitError.set(problem.fields[''] || message);
      },
    });
  }
}
