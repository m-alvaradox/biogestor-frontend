import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { readFormProblem } from '../../../../shared/utils/form-problem';
import { ModelCatalogCategory, ModelCatalogEntry } from '../../models/ml-model';
import { MlModelService } from '../../services/ml-model';

@Component({
  selector: 'app-quick-catalog-entry',
  templateUrl: './quick-catalog-entry.html',
  styles: [
    `
      :host {
        display: block;
      }
      .entry {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .error {
        color: var(--color-danger);
      }
    `,
  ],
})
export class QuickCatalogEntry {
  readonly category = input.required<ModelCatalogCategory>();
  readonly label = input.required<string>();
  readonly parentId = input<string>();
  readonly disabled = input(false);
  readonly created = output<ModelCatalogEntry>();

  private readonly service = inject(MlModelService);
  private readonly authService = inject(AuthService);
  readonly canCreate = computed(() => this.authService.allows('catalogs.create_inline'));
  readonly opened = signal(false);
  readonly name = signal('');
  readonly saving = signal(false);
  readonly error = signal('');

  save(): void {
    if (!this.canCreate() || this.disabled() || this.saving()) {
      return;
    }
    const name = this.name().trim();
    if (!name || name.length > 100) {
      this.error.set('Introduce un nombre de entre 1 y 100 caracteres.');
      return;
    }
    this.error.set('');
    this.saving.set(true);
    this.service.createCatalogEntry(this.category(), name, this.parentId()).subscribe({
      next: (entry) => {
        this.saving.set(false);
        this.name.set('');
        this.opened.set(false);
        this.created.emit(entry);
      },
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        const problem = readFormProblem(response.error);
        this.error.set(
          problem.fields['/name'] ||
            problem.fields['/parent_id'] ||
            problem.detail ||
            'No se pudo crear la etiqueta.',
        );
      },
    });
  }
}
