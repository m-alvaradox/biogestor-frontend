import { AuthUser } from './auth.models';

export const SUPERUSER = 'superuser';

export type PermissionRequirement = string | readonly string[];

export const MODEL_VERSION_FORM: PermissionRequirement = [
  'models.view',
  'model_versions.create',
  'datasets.view',
  'dataset_versions.view',
];

export const MODEL_METRICS: PermissionRequirement = ['models.view', 'metric_definitions.view'];

export function userAllows(
  user: Pick<AuthUser, 'is_superuser' | 'permissions'> | null,
  requirement: PermissionRequirement,
): boolean {
  if (!user) {
    return false;
  }

  if (user.is_superuser === true) {
    return true;
  }

  if (requirement === SUPERUSER) {
    return false;
  }

  const granted = user.permissions ?? [];
  const codes = typeof requirement === 'string' ? [requirement] : requirement;

  return codes.length > 0 && codes.every((code) => granted.includes(code));
}
