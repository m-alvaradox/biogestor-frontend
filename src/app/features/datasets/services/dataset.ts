import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  DatasetCreatePayload,
  DatasetCreated,
  DatasetDetail,
  DatasetPage,
  DatasetUpdatePayload,
  DatasetVersion,
  DatasetVersionCreatePayload,
  DatasetVersionPage,
  LinkedModelVersionPage,
} from '../models/dataset';

const DATASETS_URL = '/api/v1/datasets/';

export function deleteErrorMessage(error: HttpErrorResponse): string {
  const detail = (error.error as { detail?: unknown } | null)?.detail;

  if (error.status === 404) {
    return 'El dataset no existe o la eliminación no está disponible.';
  }

  if ([400, 403, 409].includes(error.status) && typeof detail === 'string') {
    return detail;
  }

  return 'No se pudo eliminar el dataset. Inténtalo de nuevo más tarde.';
}

@Injectable({ providedIn: 'root' })
export class DatasetService {
  private readonly http = inject(HttpClient);

  list(page?: number, typeId?: string): Observable<DatasetPage> {
    let params = page === undefined ? new HttpParams() : new HttpParams().set('page', page);
    if (typeId) {
      params = params.set('type_id', typeId);
    }

    return this.http.get<DatasetPage>(DATASETS_URL, { params });
  }

  get(id: number): Observable<DatasetDetail> {
    return this.http.get<DatasetDetail>(`${DATASETS_URL}${id}/`);
  }

  create(payload: DatasetCreatePayload): Observable<DatasetCreated> {
    return this.http.post<DatasetCreated>(DATASETS_URL, payload);
  }

  update(id: number, payload: DatasetUpdatePayload): Observable<DatasetCreated> {
    return this.http.patch<DatasetCreated>(`${DATASETS_URL}${id}/`, payload);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${DATASETS_URL}${id}/`);
  }

  listVersions(datasetId: number, cursor?: string): Observable<DatasetVersionPage> {
    let params = new HttpParams().set('limit', 20);

    if (cursor) {
      params = params.set('cursor', cursor);
    }

    return this.http.get<DatasetVersionPage>(`${DATASETS_URL}${datasetId}/versions/`, { params });
  }

  createVersion(
    datasetId: number,
    payload: DatasetVersionCreatePayload,
  ): Observable<DatasetVersion> {
    return this.http.post<DatasetVersion>(`${DATASETS_URL}${datasetId}/versions/`, payload);
  }

  deleteVersion(datasetId: number, versionId: string): Observable<void> {
    return this.http.delete<void>(`${DATASETS_URL}${datasetId}/versions/${versionId}/`);
  }

  listLinkedModels(datasetId: number, cursor?: string): Observable<LinkedModelVersionPage> {
    let params = new HttpParams().set('limit', 20);

    if (cursor) {
      params = params.set('cursor', cursor);
    }

    return this.http.get<LinkedModelVersionPage>(`${DATASETS_URL}${datasetId}/models/`, {
      params,
    });
  }
}
