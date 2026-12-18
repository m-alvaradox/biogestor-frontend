import { Routes } from '@angular/router';

import { authGuard } from './core/auth/auth.guard';
import { landingGuard, permissionGuard } from './core/auth/permission.guard';
import { MODEL_METRICS, MODEL_VERSION_FORM, SUPERUSER } from './core/auth/permissions';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/pages/login/login').then((m) => m.Login),
  },
  {
    path: '',
    loadComponent: () => import('./core/layout/app-layout/app-layout').then((m) => m.AppLayout),
    canActivate: [authGuard],
    children: [
      {
        path: 'dashboard',
        canActivate: [permissionGuard],
        data: { permission: 'dashboard.view' },
        loadComponent: () =>
          import('./features/dashboard/pages/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'datasets',
        canActivate: [permissionGuard],
        data: { permission: 'datasets.view' },
        loadComponent: () =>
          import('./features/datasets/pages/dataset-list/dataset-list').then((m) => m.DatasetList),
      },
      {
        path: 'datasets/new',
        canActivate: [permissionGuard],
        data: { permission: ['datasets.view', 'datasets.create'] },
        loadComponent: () =>
          import('./features/datasets/pages/dataset-form/dataset-form').then((m) => m.DatasetForm),
      },
      {
        path: 'datasets/:id/edit',
        canActivate: [permissionGuard],
        data: { permission: ['datasets.view', 'datasets.update'] },
        loadComponent: () =>
          import('./features/datasets/pages/dataset-form/dataset-form').then((m) => m.DatasetForm),
      },
      {
        path: 'datasets/:id/versions/new',
        canActivate: [permissionGuard],
        data: { permission: ['datasets.view', 'dataset_versions.create'] },
        loadComponent: () =>
          import('./features/datasets/pages/dataset-version-form/dataset-version-form').then(
            (m) => m.DatasetVersionForm,
          ),
      },
      {
        path: 'datasets/:id',
        canActivate: [permissionGuard],
        data: { permission: 'datasets.view' },
        loadComponent: () =>
          import('./features/datasets/pages/dataset-detail/dataset-detail').then(
            (m) => m.DatasetDetailPage,
          ),
      },
      {
        path: 'integrations',
        canActivate: [permissionGuard],
        data: { permission: 'integrations.view' },
        loadComponent: () =>
          import('./features/integration/integration').then((m) => m.Integration),
      },
      {
        path: 'integration',
        redirectTo: 'integrations',
        pathMatch: 'full',
      },
      {
        path: 'models',
        canActivate: [permissionGuard],
        data: { permission: 'models.view' },
        loadComponent: () =>
          import('./features/models/pages/model-list/model-list').then((m) => m.ModelList),
      },
      {
        path: 'models/new',
        canActivate: [permissionGuard],
        data: { permission: ['models.view', 'models.create'] },
        loadComponent: () =>
          import('./features/models/pages/model-form/model-form').then((m) => m.ModelForm),
      },
      {
        path: 'models/:id/edit',
        canActivate: [permissionGuard],
        data: { permission: ['models.view', 'models.update'] },
        loadComponent: () =>
          import('./features/models/pages/model-form/model-form').then((m) => m.ModelForm),
      },
      {
        path: 'models/:id/versions/new',
        canActivate: [permissionGuard],
        data: { permission: MODEL_VERSION_FORM },
        loadComponent: () =>
          import('./features/models/pages/model-version-form/model-version-form').then(
            (m) => m.ModelVersionForm,
          ),
      },
      {
        path: 'models/:id',
        canActivate: [permissionGuard],
        data: { permission: 'models.view' },
        loadComponent: () =>
          import('./features/models/pages/model-detail/model-detail').then((m) => m.ModelDetail),
      },
      {
        path: 'models/:id/metrics',
        canActivate: [permissionGuard],
        data: { permission: MODEL_METRICS, title: 'Métricas' },
        loadComponent: () =>
          import('./shared/pages/module-placeholder/module-placeholder').then(
            (m) => m.ModulePlaceholder,
          ),
      },
      {
        path: 'experiments',
        canActivate: [permissionGuard],
        data: { permission: 'experiments.view', title: 'Experimentos' },
        loadComponent: () =>
          import('./shared/pages/module-placeholder/module-placeholder').then(
            (m) => m.ModulePlaceholder,
          ),
      },
      {
        path: 'users',
        canActivate: [permissionGuard],
        data: { permission: SUPERUSER, title: 'Usuarios' },
        loadComponent: () =>
          import('./shared/pages/module-placeholder/module-placeholder').then(
            (m) => m.ModulePlaceholder,
          ),
      },
      {
        path: 'settings',
        canActivate: [permissionGuard],
        data: { permission: SUPERUSER },
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
      {
        path: 'sin-acceso',
        loadComponent: () => import('./shared/pages/no-access/no-access').then((m) => m.NoAccess),
      },
      {
        path: '',
        pathMatch: 'full',
        canActivate: [landingGuard],
        children: [],
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
