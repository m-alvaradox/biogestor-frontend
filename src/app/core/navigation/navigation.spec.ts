import { SUPERUSER } from '../auth/permissions';
import { NAVIGATION_ITEMS, NO_ACCESS_ROUTE, firstAllowedRoute } from './navigation';

describe('navigation', () => {
  it('should declare a permission for every module', () => {
    expect(NAVIGATION_ITEMS.map((item) => [item.route, item.permission])).toEqual([
      ['/dashboard', 'dashboard.view'],
      ['/datasets', 'datasets.view'],
      ['/models', 'models.view'],
      ['/experiments', 'experiments.view'],
      ['/users', SUPERUSER],
      ['/integrations', 'integrations.view'],
      ['/settings', SUPERUSER],
    ]);
  });

  it('should return the first module the profile may open', () => {
    const granted = new Set(['integrations.view', 'models.view']);

    expect(firstAllowedRoute((permission) => granted.has(permission as string))).toBe('/models');
  });

  it('should return the no-access page when no module is allowed', () => {
    expect(firstAllowedRoute(() => false)).toBe(NO_ACCESS_ROUTE);
  });
});
