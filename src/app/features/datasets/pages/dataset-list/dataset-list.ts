import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { HasPermission } from '../../../../shared/directives/has-permission';
import { ConfirmDialog } from '../../../../shared/ui/confirm-dialog/confirm-dialog';
import { ModelCatalogEntry } from '../../../models/models/ml-model';
import { MlModelService } from '../../../models/services/ml-model';
import { DatasetStatusBadge } from '../../components/dataset-status-badge/dataset-status-badge';
import { DatasetTypeBadge } from '../../components/dataset-type-badge/dataset-type-badge';
import { Dataset } from '../../models/dataset';
import { DatasetService, deleteErrorMessage } from '../../services/dataset';

@Component({
  imports: [
    DatePipe,
    RouterLink,
    ConfirmDialog,
    DatasetStatusBadge,
    DatasetTypeBadge,
    HasPermission,
  ],
  selector: 'app-dataset-list',
  styleUrl: './dataset-list.scss',
  templateUrl: './dataset-list.html',
})
export class DatasetList implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly catalogService = inject(MlModelService);
  private readonly authService = inject(AuthService);
  readonly canDelete = computed(() => this.authService.allows('datasets.delete'));

  private readonly navigationState = inject(Router).currentNavigation()?.extras.state;

  readonly deletedDataset = signal<string | undefined>(this.navigationState?.['deletedDataset']);

  readonly datasets = signal<Dataset[]>([]);
  readonly types = signal<ModelCatalogEntry[]>([]);
  readonly typeFilter = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly pendingDelete = signal<Dataset | null>(null);
  readonly deleting = signal(false);
  readonly deleteError = signal('');

  ngOnInit(): void {
    this.load();
    this.catalogService.listCatalog('dataset_type').subscribe({
      next: (entries) => this.types.set(entries),
      error: () => this.types.set([]),
    });
  }

  filterByType(id: string): void {
    this.typeFilter.set(id);
    this.load();
  }

  askDelete(dataset: Dataset): void {
    this.deleteError.set('');
    this.pendingDelete.set(dataset);
  }

  cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  confirmDelete(): void {
    const dataset = this.pendingDelete();

    if (!dataset || !this.canDelete()) {
      return;
    }

    this.deleting.set(true);
    this.deleteError.set('');

    this.datasetService.delete(dataset.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.datasets.update((datasets) => datasets.filter((item) => item.id !== dataset.id));
        this.deletedDataset.set(dataset.name);
        this.pendingDelete.set(null);
      },
      error: (response: HttpErrorResponse) => {
        this.deleting.set(false);
        this.deleteError.set(deleteErrorMessage(response));
        if (response.status === 404) {
          this.load();
        }
      },
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');

    this.datasetService.list(undefined, this.typeFilter()).subscribe({
      next: (page) => {
        this.datasets.set(page.results);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudo cargar el catálogo de datasets.');
        this.loading.set(false);
      },
    });
  }
}
