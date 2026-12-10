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
import { modelManagementGuard } from './model-management.guard';

describe('modelManagementGuard', () => {
  const authServiceMock = {
    restoreSession: vi.fn(),
    canManageModels: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
      ],
    });
  });

  function executeGuard(): Observable<boolean | UrlTree> {
    return TestBed.runInInjectionContext(
      () =>
        modelManagementGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot) as Observable<
          boolean | UrlTree
        >,
    );
  }

  it('should allow administrators to manage models', async () => {
    authServiceMock.restoreSession.mockReturnValue(of(true));
    authServiceMock.canManageModels.mockReturnValue(true);

    const result = await firstValueFrom(executeGuard());

    expect(result).toBe(true);
    expect(authServiceMock.canManageModels).toHaveBeenCalledOnce();
  });

  it('should redirect users without permission to the catalog', async () => {
    authServiceMock.restoreSession.mockReturnValue(of(true));
    authServiceMock.canManageModels.mockReturnValue(false);

    const result = await firstValueFrom(executeGuard());

    const router = TestBed.inject(Router);

    expect(result).toEqual(router.createUrlTree(['/models']));
    expect(authServiceMock.canManageModels).toHaveBeenCalledOnce();
  });

  it('should redirect unauthenticated users to login', async () => {
    authServiceMock.restoreSession.mockReturnValue(of(false));

    const result = await firstValueFrom(executeGuard());

    const router = TestBed.inject(Router);

    expect(result).toEqual(router.createUrlTree(['/login']));
    expect(authServiceMock.canManageModels).not.toHaveBeenCalled();
  });
});
