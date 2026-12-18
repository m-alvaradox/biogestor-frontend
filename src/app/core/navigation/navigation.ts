import { PermissionRequirement, SUPERUSER } from '../auth/permissions';

export interface NavigationItem {
  label: string;
  route: string;
  icon: string;
  permission: PermissionRequirement;
}

export const NO_ACCESS_ROUTE = '/sin-acceso';

export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  {
    label: 'Panel Principal',
    route: '/dashboard',
    icon: 'layout-dashboard',
    permission: 'dashboard.view',
  },
  {
    label: 'Datasets',
    route: '/datasets',
    icon: 'database',
    permission: 'datasets.view',
  },
  {
    label: 'Modelos',
    route: '/models',
    icon: 'brain',
    permission: 'models.view',
  },
  {
    label: 'Experimentos',
    route: '/experiments',
    icon: 'activity',
    permission: 'experiments.view',
  },
  {
    label: 'Usuarios',
    route: '/users',
    icon: 'users',
    permission: SUPERUSER,
  },
  {
    label: 'Integraciones',
    route: '/integrations',
    icon: 'plug',
    permission: 'integrations.view',
  },
  {
    label: 'Configuración',
    route: '/settings',
    icon: 'settings',
    permission: SUPERUSER,
  },
];

export function firstAllowedRoute(allows: (permission: PermissionRequirement) => boolean): string {
  return NAVIGATION_ITEMS.find((item) => allows(item.permission))?.route ?? NO_ACCESS_ROUTE;
}
