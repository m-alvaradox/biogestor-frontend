import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserService } from '../../../users/services/user';
import { MlModel, ModelCatalogEntry } from '../../models/ml-model';
import { categoryLabel, typeLabel } from '../../models/ml-model-labels';
import { MlModelService, loadErrorMessage } from '../../services/ml-model';
import { AuthService } from '../../../../core/auth/auth.service';

@Component({
  imports: [DatePipe, RouterLink],
  selector: 'app-model-list',
  styleUrl: './model-list.scss',
  templateUrl: './model-list.html',
})
export class ModelList implements OnInit {
  private readonly modelService = inject(MlModelService);
  private readonly userService = inject(UserService);
  private readonly authService = inject(AuthService);
  readonly models = signal<MlModel[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly ownerNames = signal(new Map<number, string>());
  readonly modelTypes = signal<ModelCatalogEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly loadingMore = signal(false);
  readonly loadMoreError = signal('');

  readonly typeLabel = typeLabel;
  readonly categoryLabel = categoryLabel;

  readonly canManageModels = this.authService.canManageModels;

  ngOnInit(): void {
    this.load();
    this.modelService.listCatalog('model_type').subscribe({
      next: (entries) => this.modelTypes.set(entries),
      error: () => this.modelTypes.set([]),
    });
    this.userService.list().subscribe({
      next: (users) => this.ownerNames.set(new Map(users.map((user) => [user.id, user.name]))),
      error: () => this.ownerNames.set(new Map()),
    });
  }

  ownerName(model: MlModel): string {
    return model.owner_id ? (this.ownerNames().get(model.owner_id) ?? '—') : '—';
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');

    this.modelService.list().subscribe({
      next: (page) => {
        this.models.set(page.items);
        this.nextCursor.set(page.next_cursor);
        this.loading.set(false);
      },
      error: (response: HttpErrorResponse) => {
        this.error.set(loadErrorMessage(response, 'No se pudo cargar el catálogo de modelos.'));
        this.loading.set(false);
      },
    });
  }

  loadMore(): void {
    const cursor = this.nextCursor();
    if (!cursor) {
      return;
    }

    this.loadingMore.set(true);
    this.loadMoreError.set('');

    this.modelService.list(cursor).subscribe({
      next: (page) => {
        this.models.update((models) => [...models, ...page.items]);
        this.nextCursor.set(page.next_cursor);
        this.loadingMore.set(false);
      },
      error: () => {
        this.loadMoreError.set('No se pudieron cargar más modelos.');
        this.loadingMore.set(false);
      },
    });
  }
}
