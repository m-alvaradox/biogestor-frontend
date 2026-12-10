import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { MlModel, MlModelPage, ModelVersionPage, ModelVersionStatus } from '../models/ml-model';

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

  list(cursor?: string): Observable<MlModelPage> {
    return this.http.get<MlModelPage>(MODELS_URL, { params: pageParams(cursor) });
  }

  get(id: string): Observable<MlModel> {
    return this.http.get<MlModel>(`${MODELS_URL}${id}/`);
  }

  listVersions(
    id: string,
    options: { status?: ModelVersionStatus; cursor?: string } = {},
  ): Observable<ModelVersionPage> {
    let params = pageParams(options.cursor);
    if (options.status) {
      params = params.set('status', options.status);
    }
    return this.http.get<ModelVersionPage>(`${MODELS_URL}${id}/versions/`, { params });
  }
}
