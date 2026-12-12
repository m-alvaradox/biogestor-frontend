import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  MlModel,
  MlModelPage,
  MlModelCreatePayload,
  MlModelUpdatePayload,
  ModelVersion,
  ModelVersionPage,
  ModelVersionStatus,
  ModelVersionCreatePayload,
  ModelCatalogCategory,
  ModelCatalogEntry,
} from '../models/ml-model';

const MODELS_URL = '/api/v1/models/';

export const PAGE_SIZE = 20;

export function loadErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const detail = (error.error as { detail?: unknown } | null)?.detail;

  if (error.status === 403) {
    return typeof detail === 'string'
      ? detail
      : 'Tu perfil no tiene permiso para consultar el catálogo de modelos.';
  }

  return fallback;
}

function pageParams(cursor?: string): HttpParams {
  const params = new HttpParams().set('limit', PAGE_SIZE);
  return cursor ? params.set('cursor', cursor) : params;
}

@Injectable({ providedIn: 'root' })
export class MlModelService {
  private readonly http = inject(HttpClient);

  listCatalog(
    category: ModelCatalogCategory,
    includeInactive = true,
  ): Observable<ModelCatalogEntry[]> {
    const params = new HttpParams().set('include_inactive', includeInactive);
    return this.http
      .get<{ items: ModelCatalogEntry[] }>(`/api/v1/catalogs/${category}/`, { params })
      .pipe(map(({ items }) => items));
  }

  createCatalogEntry(
    category: ModelCatalogCategory,
    name: string,
    parentId?: string,
  ): Observable<ModelCatalogEntry> {
    return this.http.post<ModelCatalogEntry>(`/api/v1/catalogs/${category}/`, {
      name,
      ...(parentId ? { parent_id: parentId } : {}),
    });
  }

  list(cursor?: string): Observable<MlModelPage> {
    return this.http.get<MlModelPage>(MODELS_URL, {
      params: pageParams(cursor),
    });
  }

  get(id: string): Observable<MlModel> {
    return this.http.get<MlModel>(`${MODELS_URL}${id}/`);
  }

  create(payload: MlModelCreatePayload): Observable<MlModel> {
    return this.http.post<MlModel>(MODELS_URL, payload);
  }

  update(id: string, payload: MlModelUpdatePayload): Observable<MlModel> {
    return this.http.patch<MlModel>(`${MODELS_URL}${id}/`, payload);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${MODELS_URL}${id}/`);
  }

  listVersions(
    id: string,
    options: { statusId?: string; status?: ModelVersionStatus; cursor?: string } = {},
  ): Observable<ModelVersionPage> {
    let params = pageParams(options.cursor);

    if (options.statusId) {
      params = params.set('status_id', options.statusId);
    } else if (options.status) {
      params = params.set('status', options.status);
    }

    return this.http.get<ModelVersionPage>(`${MODELS_URL}${id}/versions/`, { params });
  }

  createVersion(modelId: string, payload: ModelVersionCreatePayload): Observable<ModelVersion> {
    return this.http.post<ModelVersion>(`${MODELS_URL}${modelId}/versions/`, payload);
  }

  deleteVersion(modelId: string, versionId: string): Observable<void> {
    return this.http.delete<void>(`${MODELS_URL}${modelId}/versions/${versionId}/`);
  }
}
