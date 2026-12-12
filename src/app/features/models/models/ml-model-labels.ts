import {
  DatasetUsageType,
  MlModel,
  MlModelType,
  ModelCatalogEntry,
  ModelVersionStatus,
} from './ml-model';

export const ML_MODEL_TYPE_LABELS: Record<MlModelType, string> = {
  classification: 'Clasificación',
  regression: 'Regresión',
  detection: 'Detección',
  segmentation: 'Segmentación',
  tracking: 'Seguimiento',
};

export const ML_MODEL_STATUS_LABELS: Record<ModelVersionStatus, string> = {
  experimental: 'Experimental',
  evaluation: 'En evaluación',
  approved: 'Aprobado',
  obsolete: 'Obsoleto',
};

export const DATASET_USAGE_LABELS: Record<DatasetUsageType, string> = {
  training: 'Entrenamiento',
  validation: 'Validación',
  test: 'Prueba',
};

export function typeLabel(model: MlModel, entries: ModelCatalogEntry[]): string {
  return model.type_name ?? entries.find((entry) => entry.id === model.type_id)?.name ?? '—';
}

export function subtypeLabel(model: MlModel): string {
  if (model.subtype_name !== undefined) {
    return model.subtype_name ?? '—';
  }
  return model.type ? ML_MODEL_TYPE_LABELS[model.type] : '—';
}

export function versionLabel(version: {
  version_number: number;
  version_label?: string | null;
}): string {
  return version.version_label || `v${version.version_number}`;
}

export function datasetVersionLabel(usage: {
  dataset_version_id: string;
  dataset_version_number?: number;
  dataset_version_label?: string | null;
}): string {
  return (
    usage.dataset_version_label ||
    (usage.dataset_version_number === undefined
      ? usage.dataset_version_id
      : `v${usage.dataset_version_number}`)
  );
}

export function metricsSummary(metrics: Record<string, unknown> | null): string {
  if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
    return '—';
  }
  return (
    Object.entries(metrics)
      .filter(([, value]) => typeof value === 'number' && Number.isFinite(value))
      .map(([key, value]) => `${key}: ${value}`)
      .join(' · ') || '—'
  );
}
