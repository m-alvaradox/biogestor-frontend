import {
  DatasetUsage,
  DatasetUsageType,
  MlModel,
  MlModelCategory,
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

export const ML_MODEL_CATEGORY_LABELS: Record<MlModelCategory, string> = {
  statistical: 'Estadístico',
  computational: 'Computacional',
};

export const ML_MODEL_STATUS_LABELS: Record<ModelVersionStatus, string> = {
  experimental: 'Experimental',
  evaluation: 'En evaluación',
  approved: 'Aprobado',
  obsolete: 'Obsoleto',
};

export const MODEL_VERSION_STATUSES = Object.keys(ML_MODEL_STATUS_LABELS) as ModelVersionStatus[];

export const DATASET_USAGE_LABELS: Record<DatasetUsageType, string> = {
  training: 'Entrenamiento',
  validation: 'Validación',
  test: 'Prueba',
};

export function typeLabel(model: MlModel, entries: ModelCatalogEntry[]): string {
  return (
    entries.find((entry) => entry.id === model.type_id)?.name ??
    (model.type ? ML_MODEL_TYPE_LABELS[model.type] : '—')
  );
}

export function categoryLabel(category: MlModelCategory | null | undefined): string {
  return category ? (ML_MODEL_CATEGORY_LABELS[category] ?? category) : '—';
}

function percent(value: number): number {
  return value <= 1 ? value * 100 : value;
}

export function versionLabel(version: {
  version_number: number;
  version_label?: string | null;
}): string {
  return version.version_label || `v${version.version_number}`;
}

const METRIC_LABELS: Record<string, string> = {
  accuracy: 'Acc',
  precision: 'Prec',
  recall: 'Rec',
  f1: 'F1',
  f1_score: 'F1',
};

export function metricsSummary(metrics: Record<string, number>): string {
  const entries = Object.entries(metrics);
  if (entries.length === 0) {
    return '—';
  }
  return entries
    .map(([key, value]) => {
      const shown = key in METRIC_LABELS ? `${percent(value).toFixed(1)}%` : String(value);
      return `${METRIC_LABELS[key] ?? key} ${shown}`;
    })
    .join(' · ');
}

export function usageSummary(usages: DatasetUsage[]): string {
  if (usages.length === 0) {
    return '—';
  }
  return (Object.keys(DATASET_USAGE_LABELS) as DatasetUsageType[])
    .map((type) => [type, usages.filter((usage) => usage.usage_type === type).length] as const)
    .filter(([, count]) => count > 0)
    .map(([type, count]) => `${DATASET_USAGE_LABELS[type]}: ${count}`)
    .join(' · ');
}
