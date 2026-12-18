import { SUPERUSER, userAllows } from './permissions';

describe('userAllows', () => {
  const profile = { is_superuser: false, permissions: ['datasets.view', 'models.create'] };

  it('should deny everything without a user', () => {
    expect(userAllows(null, 'datasets.view')).toBe(false);
    expect(userAllows(null, SUPERUSER)).toBe(false);
  });

  it('should allow a granted permission code', () => {
    expect(userAllows(profile, 'datasets.view')).toBe(true);
  });

  it('should deny a permission that was not granted', () => {
    expect(userAllows(profile, 'datasets.delete')).toBe(false);
  });

  it('should require every permission of a list, like DRF', () => {
    expect(userAllows(profile, ['datasets.view', 'models.create'])).toBe(true);
    expect(userAllows(profile, ['datasets.view', 'models.delete'])).toBe(false);
  });

  it('should deny an empty list of permissions', () => {
    expect(userAllows(profile, [])).toBe(false);
  });

  it('should reserve the superuser requirement to superusers', () => {
    expect(userAllows(profile, SUPERUSER)).toBe(false);
    expect(userAllows({ is_superuser: true, permissions: [] }, SUPERUSER)).toBe(true);
  });

  it('should allow every permission to a superuser, like DRF', () => {
    expect(userAllows({ is_superuser: true, permissions: [] }, 'settings.update')).toBe(true);
  });

  it('should treat missing permissions from an older response as none', () => {
    const legacy = { is_superuser: false } as unknown as Parameters<typeof userAllows>[0];

    expect(userAllows(legacy, 'datasets.view')).toBe(false);
  });
});
