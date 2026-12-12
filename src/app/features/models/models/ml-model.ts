export type MlModelType =
  'classification' | 'regression' | 'detection' | 'segmentation' | 'tracking';

export type ModelCatalogCategory =
  'dataset_type' | 'dataset_status' | 'model_type' | 'model_subtype' | 'model_status';

export interface ModelCatalogEntry {
  id: string;
  category: ModelCatalogCategory;
  name: string;
  parent_id: string | null;
  is_active: boolean;
  sort_order: number;
  legacy_code?: string | null;
}

export type ModelVersionStatus = 'experimental' | 'evaluation' | 'approved' | 'obsolete';

export interface MlModel {
  id: string;
  slug: string;
  name: string;
  type: MlModelType | null;
  type_id?: string;
  subtype_id?: string | null;
  type_name?: string;
  subtype_name?: string | null;
  description?: string | null;
  owner_id?: number | null;
  created_at: string;
}

export interface MlModelPage {
  items: MlModel[];
  next_cursor: string | null;
}

export type DatasetUsageType = 'training' | 'validation' | 'test';

export interface DatasetUsage {
  dataset_version_id: string;
  usage_type: DatasetUsageType;
}

export interface ModelVersionDatasetUsage extends DatasetUsage {
  dataset_version_number?: number;
  dataset_version_label?: string | null;
  dataset?: { id: number; name: string };
}

export interface ModelVersion {
  id: string;
  model_id: string;
  version_number: number;
  version_label?: string;
  algorithm?: string | null;
  status: ModelVersionStatus | null;
  status_id?: string;
  metrics: Record<string, unknown> | null;
  parameters: Record<string, unknown>;
  artifact_uri: string;
  checksum: string | null;
  dataset_usages: ModelVersionDatasetUsage[];
  created_by_id: number;
  created_at: string;
}

export interface ModelVersionPage {
  items: ModelVersion[];
  next_cursor: string | null;
}

export interface MlModelCreatePayload {
  slug: string;
  name: string;
  type_id: string;
  subtype_id?: string;
  description?: string;
  owner_id?: number;
}

export interface MlModelUpdatePayload {
  name?: string;
  type_id?: string;
  subtype_id?: string | null;
  description?: string | null;
  owner_id?: number | null;
}

export interface ModelVersionCreatePayload {
  version_label: string;
  algorithm?: string;
  status_id?: string;
  artifact_uri: string;
  checksum?: string;
  dataset_usages: DatasetUsage[];
}
