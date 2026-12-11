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
  type: DatasetType | null;
  type_id?: string | null;
  type_name?: string | null;
  status: DatasetStatus | '' | null;
  status_id?: string | null;
  status_name?: string | null;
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

export type DatasetMetadataValue =
  | string
  | number
  | boolean
  | null
  | DatasetMetadataValue[]
  | { [key: string]: DatasetMetadataValue };

export type DatasetMetadata = Record<string, DatasetMetadataValue>;
export type DatasetTemporalMetadataType = 'date' | 'datetime';
export type DatasetMetadataTypes = Partial<Record<string, DatasetTemporalMetadataType>>;

export interface DatasetDetail extends Dataset {
  description: string | null;
  metadata: DatasetMetadata;
  metadata_types?: DatasetMetadataTypes;
  storage_uri?: string | null;
  species: string | null;
  farm: string | null;
  pool: string | null;
  capture_date: string | null;
  type_metadata: Record<string, unknown> | null;
  storage: DatasetStorage;
  license?: string | null;
}

export interface DatasetCreatePayload {
  name: string;
  type?: DatasetType;
  type_id?: string;
  status?: DatasetStatus;
  status_id?: string | null;
  description?: string | null;
  metadata?: DatasetMetadata;
  metadata_types?: DatasetMetadataTypes;
  storage_uri?: string | null;
  owner?: number | null;
}

export interface DatasetCreated {
  id: number;
  name: string;
}

export interface DatasetUpdatePayload {
  name?: string;
  type?: DatasetType;
  type_id?: string;
  status?: DatasetStatus;
  status_id?: string | null;
  description?: string | null;
  metadata?: DatasetMetadata;
  metadata_types?: DatasetMetadataTypes;
  storage_uri?: string | null;
  owner?: number | null;
}

export interface DatasetVersion {
  has_links?: boolean;
  id: string;
  dataset_id: number;
  version_number: number;
  version_label?: string | null;
  storage_uri: string;
  checksum: string | null;
  metadata: Record<string, unknown>;
  created_by_id: number;
  created_at: string;
}

export interface DatasetVersionPage {
  items: DatasetVersion[];
  next_cursor: string | null;
}

export interface DatasetVersionCreatePayload {
  version_label: string;
  storage_uri: string;
  checksum?: string;
}

export interface LinkedModel {
  id: string;
  name: string;
}

export interface LinkedDatasetUsage {
  dataset_version_id: string;
  dataset_version_number: number;
  dataset_version_label?: string | null;
  usage_type: DatasetUsageType;
}

export interface LinkedModelVersion {
  id: string;
  version_number: number;
  version_label: string | null;
  status: ModelVersionStatus | null;
  status_id?: string;
  created_at: string;
  model: LinkedModel;
  dataset_usages: LinkedDatasetUsage[];
}

export interface LinkedModelVersionPage {
  items: LinkedModelVersion[];
  next_cursor: string | null;
}
