import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { UserService } from '../../../users/services/user';
import { ModelStatusBadge } from '../../components/model-status-badge/model-status-badge';
import { MlModel, ModelCatalogEntry, ModelVersion } from '../../models/ml-model';
import {
  DATASET_USAGE_LABELS,
  subtypeLabel,
  datasetVersionLabel,
  metricsSummary,
  typeLabel,
  versionLabel,
} from '../../models/ml-model-labels';
import { MlModelService, loadErrorMessage } from '../../services/ml-model';
import { AuthService } from '../../../../core/auth/auth.service';
import { MODEL_METRICS, MODEL_VERSION_FORM } from '../../../../core/auth/permissions';
import { ExternalReference } from '../../../../shared/ui/external-reference/external-reference';
import { ConfirmDialog } from '../../../../shared/ui/confirm-dialog/confirm-dialog';
import { HasPermission } from '../../../../shared/directives/has-permission';
import { versionDeleteError } from '../../../../shared/utils/version-delete-error';

@Component({
  imports: [
    DatePipe,
    RouterLink,
    ModelStatusBadge,
    ExternalReference,
    ConfirmDialog,
    HasPermission,
  ],
  selector: 'app-model-detail',
  styleUrl: './model-detail.scss',
  templateUrl: './model-detail.html',
})
export class ModelDetail implements OnInit {
  private readonly modelService = inject(MlModelService);
  private readonly router = inject(Router);
  private readonly userService = inject(UserService);
  private readonly authService = inject(AuthService);

  readonly id = input.required<string>();

  readonly model = signal<MlModel | null>(null);
  readonly ownerName = signal('—');
  readonly modelTypes = signal<ModelCatalogEntry[]>([]);
  readonly subtypeName = signal('—');
  readonly loading = signal(false);
  readonly notFound = signal(false);
  readonly error = signal('');
  readonly confirmingDelete = signal(false);
  readonly deletingModel = signal(false);
  readonly modelDeleteError = signal('');

  readonly versions = signal<ModelVersion[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly versionsLoading = signal(false);
  readonly versionsError = signal('');
  readonly versionsUnavailable = signal(false);
  readonly statusFilter = signal('');
  readonly versionToDelete = signal<ModelVersion | null>(null);
  readonly deletingVersion = signal(false);
  readonly versionDeleteError = signal('');
  readonly versionDeleteSuccess = signal('');

  readonly statuses = signal<ModelCatalogEntry[]>([]);
  readonly statusNames = computed(() => new Map(this.statuses().map(({ id, name }) => [id, name])));

  readonly typeLabel = typeLabel;
  readonly versionLabel = versionLabel;
  readonly metricsSummary = metricsSummary;
  readonly datasetVersionLabel = datasetVersionLabel;
  readonly usageLabels = DATASET_USAGE_LABELS;

  readonly canViewVersions = computed(() => this.authService.allows('model_versions.view'));
  readonly canOpenDatasets = computed(() => this.authService.allows('datasets.view'));
  readonly canDeleteVersions = computed(() =>
    this.authService.allows(['model_versions.view', 'model_versions.delete']),
  );
  readonly canDeleteModel = computed(() => this.authService.allows('models.delete'));
  readonly modelVersionForm = MODEL_VERSION_FORM;
  readonly modelMetrics = MODEL_METRICS;

  ngOnInit(): void {
    this.load();
    this.modelService.listCatalog('model_status').subscribe({
      next: (entries) => this.statuses.set(entries),
      error: () => this.statuses.set([]),
    });
  }

  askDeleteModel(): void {
    this.modelDeleteError.set('');
    this.confirmingDelete.set(true);
  }

  confirmDeleteModel(): void {
    const model = this.model();
    if (!model || !this.canDeleteModel() || this.deletingModel()) {
      return;
    }

    this.deletingModel.set(true);
    this.modelDeleteError.set('');
    this.modelService.delete(model.id).subscribe({
      next: () => void this.router.navigate(['/models']),
      error: (response: HttpErrorResponse) => {
        this.deletingModel.set(false);
        this.modelDeleteError.set(
          response.status === 409
            ? 'El modelo tiene versiones registradas y no se puede eliminar.'
            : loadErrorMessage(response, 'No se pudo eliminar el modelo.'),
        );
      },
    });
  }

  load(): void {
    this.error.set('');
    this.notFound.set(false);
    this.loading.set(true);

    this.modelService.get(this.id()).subscribe({
      next: (model) => {
        this.model.set(model);
        this.loading.set(false);
        this.loadOwner(model.owner_id);
        if (model.type_id) {
          this.modelService.listCatalog('model_type').subscribe({
            next: (entries) => this.modelTypes.set(entries),
            error: () => this.modelTypes.set([]),
          });
        }
        this.subtypeName.set(subtypeLabel(model));
        if (model.subtype_id && model.subtype_name === undefined) {
          this.modelService.listCatalog('model_subtype').subscribe({
            next: (entries) =>
              this.subtypeName.set(
                entries.find((entry) => entry.id === model.subtype_id)?.name ?? subtypeLabel(model),
              ),
          });
        }
        if (this.canViewVersions()) {
          this.loadVersions();
        }
      },
      error: (response: HttpErrorResponse) => {
        if (response.status === 404 || response.status === 400) {
          this.notFound.set(true);
        } else {
          this.error.set(loadErrorMessage(response, 'No se pudo cargar el modelo.'));
        }
        this.loading.set(false);
      },
    });
  }

  loadVersions(cursor?: string): void {
    this.versionsError.set('');
    this.versionsUnavailable.set(false);
    this.versionsLoading.set(true);

    if (!cursor) {
      this.versions.set([]);
      this.nextCursor.set(null);
    }

    const statusId = this.statusFilter() || undefined;

    this.modelService.listVersions(this.id(), { statusId, cursor }).subscribe({
      next: (page) => {
        this.versions.update((versions) => [...versions, ...page.items]);
        this.nextCursor.set(page.next_cursor);
        this.versionsLoading.set(false);
      },
      error: (response: HttpErrorResponse) => {
        if (response.status === 404) {
          this.versionsUnavailable.set(true);
        } else {
          this.versionsError.set('No se pudo cargar el historial de versiones.');
        }
        this.versionsLoading.set(false);
      },
    });
  }

  filterVersions(status: string): void {
    this.statusFilter.set(status);
    this.loadVersions();
  }

  loadMoreVersions(): void {
    const cursor = this.nextCursor();
    if (cursor) {
      this.loadVersions(cursor);
    }
  }

  askDeleteVersion(version: ModelVersion): void {
    this.versionDeleteError.set('');
    this.versionDeleteSuccess.set('');
    this.versionToDelete.set(version);
  }

  cancelDeleteVersion(): void {
    this.versionToDelete.set(null);
  }

  confirmDeleteVersion(): void {
    const version = this.versionToDelete();
    if (
      !version ||
      version.dataset_usages.length ||
      this.deletingVersion() ||
      !this.canDeleteVersions()
    ) {
      return;
    }

    this.deletingVersion.set(true);
    this.versionDeleteError.set('');
    this.modelService.deleteVersion(this.id(), version.id).subscribe({
      next: () => {
        this.versions.update((versions) => versions.filter(({ id }) => id !== version.id));
        this.versionToDelete.set(null);
        this.versionDeleteSuccess.set(`Versión «${versionLabel(version)}» eliminada.`);
        this.deletingVersion.set(false);
      },
      error: (response: HttpErrorResponse) => {
        this.versionDeleteError.set(versionDeleteError(response));
        this.deletingVersion.set(false);
      },
    });
  }

  private loadOwner(ownerId: number | null | undefined): void {
    this.ownerName.set('—');
    if (!ownerId) {
      return;
    }
    this.userService.list().subscribe({
      next: (users) => this.ownerName.set(users.find((user) => user.id === ownerId)?.name ?? '—'),
      error: () => this.ownerName.set('—'),
    });
  }
}
