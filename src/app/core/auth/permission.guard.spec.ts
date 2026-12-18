import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Observable, firstValueFrom, of } from 'rxjs';

import { AuthService } from './auth.service';
import { landingGuard, permissionGuard } from './permission.guard';
import { PermissionRequirement, SUPERUSER, userAllows } from './permissions';

describe('permission guards', () => {
  let granted: string[];
  let superuser: boolean;

  const authServiceMock = {
    restoreSession: vi.fn(),
    allows: (requirement: PermissionRequirement) =>
      userAllows({ is_superuser: superuser, permissions: granted }, requirement),
  };

  beforeEach(() => {
    granted = [];
    superuser = false;
    authServiceMock.restoreSession.mockReset();
    authServiceMock.restoreSession.mockReturnValue(of(true));

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: authServiceMock }],
    });
  });

  function runPermissionGuard(permission?: PermissionRequirement): Promise<boolean | UrlTree> {
    const route = { data: permission === undefined ? {} : { permission } };

    return firstValueFrom(
      TestBed.runInInjectionContext(
        () =>
          permissionGuard(
            route as unknown as ActivatedRouteSnapshot,
            {} as RouterStateSnapshot,
          ) as Observable<boolean | UrlTree>,
      ),
    );
  }

  function runLandingGuard(): Promise<boolean | UrlTree> {
    return firstValueFrom(
      TestBed.runInInjectionContext(
        () =>
          landingGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot) as Observable<
            boolean | UrlTree
          >,
      ),
    );
  }

  function url(result: boolean | UrlTree): string {
    return result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : String(result);
  }

  describe('permissionGuard', () => {
    it('should send a visitor without a session to login', async () => {
      authServiceMock.restoreSession.mockReturnValue(of(false));
      granted = ['models.create'];

      expect(url(await runPermissionGuard('models.create'))).toBe('/login');
    });

    it('should allow a profile with the required permission', async () => {
      granted = ['models.view', 'models.create'];

      expect(await runPermissionGuard('models.create')).toBe(true);
    });

    it('should deny a route that declares no permission', async () => {
      granted = ['datasets.view'];

      expect(url(await runPermissionGuard())).toBe('/datasets');
    });

    it('should require every permission of a compound requirement', async () => {
      granted = ['datasets.view', 'models.create'];

      expect(url(await runPermissionGuard(['models.view', 'models.create']))).toBe('/datasets');
    });

    it('should redirect a profile without permission to its first allowed module', async () => {
      granted = ['datasets.view', 'models.view'];

      expect(url(await runPermissionGuard('models.create'))).toBe('/datasets');
    });

    it('should reserve superuser routes to superusers', async () => {
      granted = ['dashboard.view', 'datasets.view'];

      expect(url(await runPermissionGuard(SUPERUSER))).toBe('/dashboard');

      superuser = true;

      expect(await runPermissionGuard(SUPERUSER)).toBe(true);
    });

    it('should send a profile without modules to the no-access page', async () => {
      expect(url(await runPermissionGuard('datasets.view'))).toBe('/sin-acceso');
    });
  });

  describe('landingGuard', () => {
    it('should send a visitor without a session to login', async () => {
      authServiceMock.restoreSession.mockReturnValue(of(false));

      expect(url(await runLandingGuard())).toBe('/login');
    });

    it('should open the dashboard when it is allowed', async () => {
      granted = ['dashboard.view', 'datasets.view'];

      expect(url(await runLandingGuard())).toBe('/dashboard');
    });

    it('should open the first allowed module otherwise', async () => {
      granted = ['experiments.view'];

      expect(url(await runLandingGuard())).toBe('/experiments');
    });
  });
});
