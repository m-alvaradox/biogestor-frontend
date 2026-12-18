import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';

export const CATEGORIES = {
  dataset_type: 'Tipos de dataset',
  dataset_status: 'Estados de dataset',
  model_type: 'Tipos de modelo',
  model_subtype: 'Subtipos de modelo',
  model_status: 'Estados de versión de modelo',
  metric_unit: 'Unidades de métricas',
  department: 'Departamentos',
} as const;

export type Category = keyof typeof CATEGORIES;

export interface Label {
  id: string;
  category: Category;
  name: string;
  parent_id: string | null;
  sort_order: number;
  is_active: boolean;
}

type LabelChanges = Partial<Pick<Label, 'name' | 'parent_id' | 'sort_order' | 'is_active'>>;

export interface Organization {
  name: string;
  updated_at: string;
  updated_by: { id: number; name: string } | null;
}

@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly http = inject(HttpClient);
  private readonly organizationUrl = '/api/v1/settings/organization/';

  organization() {
    return this.http.get<Organization>(this.organizationUrl);
  }

  renameOrganization(name: string) {
    return this.http.patch<Organization>(this.organizationUrl, { name });
  }

  labels(category: Category, includeInactive: boolean, type?: string) {
    let params = new HttpParams().set('include_inactive', includeInactive);
    if (type) params = params.set('type_id', type);
    return this.http
      .get<{ items: Label[] }>(this.catalogUrl(category), { params })
      .pipe(map(({ items }) => items));
  }

  createLabel(category: Category, name: string, parentId: string) {
    return this.http.post<Label>(this.catalogUrl(category), {
      name,
      ...(parentId ? { parent_id: parentId } : {}),
    });
  }

  updateLabel(label: Label, changes: LabelChanges) {
    return this.http.patch<Label>(this.catalogUrl(label.category, label.id), changes);
  }

  deleteLabel(label: Label) {
    return this.http.delete<void>(this.catalogUrl(label.category, label.id));
  }

  private catalogUrl(category: Category, id?: string) {
    return `/api/v1/catalogs/${category}/${id ? id + '/' : ''}`;
  }
}
