import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { HasPermission } from '../../../../shared/directives/has-permission';
import { ConfirmDialog } from '../../../../shared/ui/confirm-dialog/confirm-dialog';
import { ExternalReference } from '../../../../shared/ui/external-reference/external-reference';
import { versionDeleteError } from '../../../../shared/utils/version-delete-error';
import { ModelStatusBadge } from '../../../models/components/model-status-badge/model-status-badge';
import { MlModelService } from '../../../models/services/ml-model';
import {
  DATASET_USAGE_LABELS,
  datasetVersionLabel,
  versionLabel,
} from '../../../models/models/ml-model-labels';
import { UserService } from '../../../users/services/user';
import { DatasetStatusBadge } from '../../components/dataset-status-badge/dataset-status-badge';
import { DatasetTypeBadge } from '../../components/dataset-type-badge/dataset-type-badge';
import {
  DatasetDetail,
  DatasetMetadataValue,
  DatasetVersion,
  LinkedDatasetUsage,
  LinkedModelVersion,
} from '../../models/dataset';
import { DatasetService, deleteErrorMessage } from '../../services/dataset';

function successMessageFrom(state: Record<string, unknown> | undefined): string {
  const version = state?.['createdDatasetVersion'];
  if (typeof version === 'string') {
    return `Versión "${version}" registrada correctamente.`;
  }
  const created = state?.['createdDataset'];
  if (typeof created === 'string') {
    return `Dataset "${created}" registrado correctamente.`;
  }
  const updated = state?.['updatedDataset'];
  if (typeof updated === 'string') {
    return `Dataset "${updated}" actualizado correctamente.`;
  }
  return '';
}

export function usageText(usages: LinkedDatasetUsage[]): string {
  return usages
    .map(
      (usage) =>
        `${DATASET_USAGE_LABELS[usage.usage_type] ?? usage.usage_type} (${datasetVersionLabel(usage)})`,
    )
    .join(' · ');
}

export function shortChecksum(checksum: string | null): string {
  if (!checksum) {
    return '—';
  }
  return checksum.length > 12 ? `${checksum.slice(0, 12)}…` : checksum;
}

@Component({
  imports: [
    DatePipe,
    RouterLink,
    ConfirmDialog,
    ExternalReference,
    DatasetStatusBadge,
    DatasetTypeBadge,
    ModelStatusBadge,
    HasPermission,
  ],
  selector: 'app-dataset-detail',
  styleUrl: './dataset-detail.scss',
  templateUrl: './dataset-detail.html',
})
export class DatasetDetailPage implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly modelService = inject(MlModelService);
  private readonly router = inject(Router);
  private readonly userService = inject(UserService);

  readonly id = input.required<string>();
  private readonly authService = inject(AuthService);
  readonly canViewVersions = computed(() => this.authService.allows('dataset_versions.view'));
  readonly canViewLinkedModels = computed(() => this.authService.allows('model_versions.view'));
  readonly canOpenModels = computed(() => this.authService.allows('models.view'));
  readonly canDeleteDataset = computed(() => this.authService.allows('datasets.delete'));
  readonly canDeleteDatasetVersions = computed(() =>
    this.authService.allows(['dataset_versions.view', 'dataset_versions.delete']),
  );

  private readonly navigationState = this.router.currentNavigation()?.extras.state;

  readonly successMessage = successMessageFrom(this.navigationState);

  readonly dataset = signal<DatasetDetail | null>(null);
  readonly loading = signal(false);
  readonly notFound = signal(false);
  readonly error = signal('');
  readonly confirmingDelete = signal(false);
  readonly deleting = signal(false);
  readonly deleteError = signal('');

  readonly versions = signal<DatasetVersion[]>([]);
  readonly versionsCursor = signal<string | null>(null);
  readonly versionsLoading = signal(false);
  readonly versionsError = signal('');
  readonly versionToDelete = signal<DatasetVersion | null>(null);
  readonly deletingVersion = signal(false);
  readonly versionDeleteError = signal('');
  readonly versionDeleteSuccess = signal('');
  readonly userNames = signal<Map<number, string>>(new Map());

  readonly linkedModels = signal<LinkedModelVersion[]>([]);
  readonly linkedCursor = signal<string | null>(null);
  readonly linkedLoading = signal(false);
  readonly linkedError = signal('');
  readonly linkedUnavailable = signal(false);
  readonly linkedStatusNames = signal<Map<string, string> | null>(null);

  readonly versionLabel = versionLabel;
  readonly usageText = usageText;
  readonly shortChecksum = shortChecksum;

  reference(dataset: DatasetDetail): string | null {
    return dataset.storage_uri !== undefined ? dataset.storage_uri : dataset.storage.s3_uri;
  }

  readonly metadataEntries = computed(() =>
    Object.entries(this.dataset()?.metadata ?? {}).map(([key, value]) => ({
      key,
      value: this.formatMetadataValue(value),
      structured: typeof value === 'object' && value !== null,
    })),
  );

  ngOnInit(): void {
    this.load();
  }

  askDelete(): void {
    this.deleteError.set('');
    this.confirmingDelete.set(true);
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
  }

  confirmDelete(): void {
    const dataset = this.dataset();

    if (!dataset || !this.canDeleteDataset()) {
      return;
    }

    this.deleting.set(true);
    this.deleteError.set('');

    this.datasetService.delete(dataset.id).subscribe({
      next: () =>
        void this.router.navigate(['/datasets'], { state: { deletedDataset: dataset.name } }),
      error: (response: HttpErrorResponse) => {
        this.deleting.set(false);
        this.deleteError.set(deleteErrorMessage(response));
      },
    });
  }

  load(): void {
    const id = Number(this.id());

    this.error.set('');
    this.notFound.set(false);

    if (!Number.isInteger(id) || id <= 0) {
      this.notFound.set(true);
      return;
    }

    this.loading.set(true);

    this.datasetService.get(id).subscribe({
      next: (dataset) => {
        this.dataset.set(dataset);
        this.loading.set(false);
        if (this.canViewVersions()) {
          this.loadVersions();
        }
        if (this.canViewLinkedModels()) {
          this.loadLinkedModels();
        }
        this.loadUsers();
      },
      error: (response: HttpErrorResponse) => {
        if (response.status === 404) {
          this.notFound.set(true);
        } else {
          this.error.set('No se pudo cargar el dataset.');
        }
        this.loading.set(false);
      },
    });
  }

  loadVersions(cursor?: string): void {
    const dataset = this.dataset();

    if (!dataset) {
      return;
    }

    this.versionsError.set('');
    this.versionsLoading.set(true);

    if (!cursor) {
      this.versions.set([]);
      this.versionsCursor.set(null);
    }

    this.datasetService.listVersions(dataset.id, cursor).subscribe({
      next: (page) => {
        this.versions.update((versions) => [...versions, ...page.items]);
        this.versionsCursor.set(page.next_cursor);
        this.versionsLoading.set(false);
      },
      error: () => {
        this.versionsError.set('No se pudo cargar el historial de versiones.');
        this.versionsLoading.set(false);
      },
    });
  }

  loadMoreVersions(): void {
    const cursor = this.versionsCursor();
    if (cursor) {
      this.loadVersions(cursor);
    }
  }

  askDeleteVersion(version: DatasetVersion): void {
    this.versionDeleteError.set('');
    this.versionDeleteSuccess.set('');
    this.versionToDelete.set(version);
  }

  cancelDeleteVersion(): void {
    this.versionToDelete.set(null);
  }

  confirmDeleteVersion(): void {
    const dataset = this.dataset();
    const version = this.versionToDelete();
    if (
      !dataset ||
      version?.has_links !== false ||
      this.deletingVersion() ||
      !this.canDeleteDatasetVersions()
    ) {
      return;
    }

    this.deletingVersion.set(true);
    this.versionDeleteError.set('');
    this.datasetService.deleteVersion(dataset.id, version.id).subscribe({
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

  loadLinkedModels(cursor?: string): void {
    const dataset = this.dataset();

    if (!dataset) {
      return;
    }

    this.linkedError.set('');
    this.linkedUnavailable.set(false);
    this.linkedLoading.set(true);

    if (!cursor) {
      this.linkedModels.set([]);
      this.linkedCursor.set(null);
    }

    this.datasetService.listLinkedModels(dataset.id, cursor).subscribe({
      next: (page) => {
        this.linkedModels.update((items) => [...items, ...page.items]);
        this.linkedCursor.set(page.next_cursor);
        this.linkedLoading.set(false);
        if (this.linkedStatusNames() === null && page.items.some((item) => item.status_id)) {
          this.linkedStatusNames.set(new Map());
          this.modelService.listCatalog('model_status').subscribe({
            next: (entries) =>
              this.linkedStatusNames.set(new Map(entries.map(({ id, name }) => [id, name]))),
            error: () => this.linkedStatusNames.set(null),
          });
        }
      },
      error: (response: HttpErrorResponse) => {
        if (response.status === 404) {
          this.linkedUnavailable.set(true);
        } else {
          this.linkedError.set('No se pudieron cargar los modelos vinculados.');
        }
        this.linkedLoading.set(false);
      },
    });
  }

  loadMoreLinkedModels(): void {
    const cursor = this.linkedCursor();
    if (cursor) {
      this.loadLinkedModels(cursor);
    }
  }

  userName(id: number): string {
    return this.userNames().get(id) ?? '—';
  }

  private formatMetadataValue(value: DatasetMetadataValue): string {
    if (value === null) {
      return 'null';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  }

  private loadUsers(): void {
    this.userService.list().subscribe({
      next: (users) => this.userNames.set(new Map(users.map((user) => [user.id, user.name]))),
      error: () => this.userNames.set(new Map()),
    });
  }
}
