import { DatasetUsageType, ModelVersionStatus } from '../../models/models/ml-model';

export type DatasetType = 'audio' | 'image' | 'video' | 'csv' | 'text' | 'other';

export type DatasetStatus = 'active' | 'processing' | 'archived' | 'error';

export interface DatasetOwner {
  id: number;
  name: string;
}

export interface Dataset {
  id: number;
  name: string;
  type: DatasetType;
  status: DatasetStatus | '' | null;
  owner: DatasetOwner | null;
  created_at: string;
}

export interface DatasetPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: Dataset[];
}

export interface DatasetStorage {
  s3_uri: string | null;
  file_format: string | null;
  size_bytes: number | null;
  file_count: number | null;
}

export interface DatasetDetail extends Dataset {
  species: string | null;
  farm: string | null;
  pool: string | null;
  capture_date: string | null;
  type_metadata: Record<string, unknown> | null;
  storage: DatasetStorage;
  description?: string | null;
  license?: string | null;
}

export interface DatasetCreatePayload {
  name: string;
  type: DatasetType;
  status: DatasetStatus;
  description: string | null;
  species: string | null;
  farm: string | null;
  pool: string | null;
  capture_date: string | null;
  license: string | null;
  owner: number | null;
  type_metadata: Record<string, unknown> | null;
  storage: DatasetStorage;
}

export interface DatasetCreated extends Omit<DatasetCreatePayload, 'status'> {
  id: number;
  status: DatasetStatus | null;
  created_at: string;
}

export type DatasetUpdatePayload = Partial<DatasetCreatePayload>;

export interface DatasetVersion {
  id: string;
  dataset_id: number;
  version_number: number;
  storage_uri: string;
  checksum: string;
  metadata: Record<string, unknown>;
  created_by_id: number;
  created_at: string;
}

export interface DatasetVersionPage {
  items: DatasetVersion[];
  next_cursor: string | null;
}

export interface LinkedModel {
  id: string;
  name: string;
}

export interface LinkedDatasetUsage {
  dataset_version_id: string;
  dataset_version_number: number;
  usage_type: DatasetUsageType;
}

export interface LinkedModelVersion {
  id: string;
  version_number: number;
  version_label: string | null;
  status: ModelVersionStatus;
  created_at: string;
  model: LinkedModel;
  dataset_usages: LinkedDatasetUsage[];
}

export interface LinkedModelVersionPage {
  items: LinkedModelVersion[];
  next_cursor: string | null;
}
