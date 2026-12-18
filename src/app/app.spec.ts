import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { App } from './app';
import { routes } from './app.routes';

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';

import { AuthUser } from './core/auth/auth.models';
import { AuthService } from './core/auth/auth.service';
import { PermissionRequirement, userAllows } from './core/auth/permissions';

describe('App', () => {
  const superuser: AuthUser = {
    id: 1,
    name: 'Admin BioGestor',
    email: 'admin@example.com',
    role: 'administrator',
    dept: 'Investigación',
    is_superuser: true,
    permissions: [],
  };

  const user = signal<AuthUser | null>(superuser);

  const authServiceMock = {
    restoreSession: vi.fn(),
    user: user.asReadonly(),
    allows: (requirement: PermissionRequirement) => userAllows(user(), requirement),
  };

  function signInWith(permissions: string[]): void {
    user.set({ ...superuser, is_superuser: false, permissions });
  }

  beforeEach(async () => {
    user.set(superuser);
    authServiceMock.restoreSession.mockReset();
    authServiceMock.restoreSession.mockReturnValue(of(true));

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authServiceMock },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should redirect the root route to the dashboard', async () => {
    const harness = await RouterTestingHarness.create('/');
    const router = TestBed.inject(Router);

    expect(router.url).toBe('/dashboard');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Panel principal',
    );

    expect(harness.routeNativeElement?.querySelectorAll('app-stat-card').length).toBe(4);
  });

  it('should navigate to the Datasets catalog', async () => {
    const harness = await RouterTestingHarness.create('/datasets');

    expect(harness.routeNativeElement?.querySelector('app-dataset-list')).not.toBeNull();

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Datasets');
  });

  it('should navigate to the Models catalog and a model detail', async () => {
    const harness = await RouterTestingHarness.create('/models');

    expect(harness.routeNativeElement?.querySelector('app-model-list')).not.toBeNull();

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Catálogo de modelos',
    );

    await harness.navigateByUrl('/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f');

    expect(harness.routeNativeElement?.querySelector('app-model-detail')).not.toBeNull();
  });

  it('should navigate to the Experiments placeholder', async () => {
    const harness = await RouterTestingHarness.create('/experiments');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Experimentos');
  });

  it.each(['/observations', '/notifications', '/model-versions'])(
    'should redirect the removed route %s to the dashboard',
    async (path) => {
      await RouterTestingHarness.create(path);

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    },
  );

  it('should keep version registration under datasets and models', async () => {
    const harness = await RouterTestingHarness.create('/datasets/42/versions/new');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Registrar versión de dataset',
    );

    await harness.navigateByUrl('/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f/versions/new');
    expect(harness.routeNativeElement?.querySelector('app-model-version-form')).not.toBeNull();
  });

  it('should redirect the legacy integration route', async () => {
    const harness = await RouterTestingHarness.create('/integration');
    const router = TestBed.inject(Router);

    expect(router.url).toBe('/integrations');

    expect(harness.routeNativeElement?.querySelector('app-integration')).not.toBeNull();
  });

  describe('with a restricted profile', () => {
    it.each([
      ['/datasets/new', '/datasets'],
      ['/datasets/42/edit', '/datasets'],
      ['/datasets/42/versions/new', '/datasets'],
      ['/models/new', '/datasets'],
      ['/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f/edit', '/datasets'],
      ['/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f/versions/new', '/datasets'],
      ['/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f/metrics', '/datasets'],
      ['/dashboard', '/datasets'],
      ['/integrations', '/datasets'],
      ['/experiments', '/datasets'],
      ['/users', '/datasets'],
      ['/settings', '/datasets'],
    ])('should not open %s by direct URL', async (path, fallback) => {
      signInWith(['datasets.view', 'models.view']);

      await RouterTestingHarness.create(path);

      expect(TestBed.inject(Router).url).toBe(fallback);
    });

    it('should open the routes the profile is allowed to use', async () => {
      signInWith(['datasets.view', 'datasets.create']);

      const harness = await RouterTestingHarness.create('/datasets/new');

      expect(TestBed.inject(Router).url).toBe('/datasets/new');
      expect(harness.routeNativeElement?.querySelector('form')).not.toBeNull();
    });

    it('should open the model metrics with permission to view metric definitions', async () => {
      signInWith(['models.view', 'metric_definitions.view']);

      const harness = await RouterTestingHarness.create(
        '/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f/metrics',
      );

      expect(TestBed.inject(Router).url).toBe(
        '/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f/metrics',
      );
      expect(harness.routeNativeElement?.textContent).toContain('Métricas');
    });

    it('should require viewing the module to open its forms', async () => {
      signInWith(['datasets.view', 'models.update', 'model_versions.create']);

      await RouterTestingHarness.create('/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f/edit');

      expect(TestBed.inject(Router).url).toBe('/datasets');
    });

    it('should start on the first allowed module', async () => {
      signInWith(['models.view']);

      await RouterTestingHarness.create('/');

      expect(TestBed.inject(Router).url).toBe('/models');
    });

    it('should show the no-access page to a profile without modules', async () => {
      signInWith([]);

      const harness = await RouterTestingHarness.create('/datasets');

      expect(TestBed.inject(Router).url).toBe('/sin-acceso');
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Sin acceso');
    });
  });

  it('should leave the active route when the renewed session loses its permission', async () => {
    const harness = await RouterTestingHarness.create('/users');
    const router = TestBed.inject(Router);

    expect(router.url).toBe('/users');

    signInWith(['datasets.view']);
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();

    expect(router.url).toBe('/datasets');
  });

  it('should keep the active route when the renewed session still allows it', async () => {
    signInWith(['datasets.view', 'models.view']);
    const harness = await RouterTestingHarness.create('/datasets');
    const router = TestBed.inject(Router);

    signInWith(['datasets.view']);
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();

    expect(router.url).toBe('/datasets');
  });

  it('should redirect protected routes to the login without a session', async () => {
    authServiceMock.restoreSession.mockReturnValue(of(false));

    const harness = await RouterTestingHarness.create('/datasets');
    const router = TestBed.inject(Router);

    expect(router.url).toBe('/login');
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe('app-login');
    expect(harness.fixture.nativeElement.querySelector('app-sidebar')).toBeNull();
  });

  it('should redirect unknown routes to the login without a session', async () => {
    authServiceMock.restoreSession.mockReturnValue(of(false));

    await RouterTestingHarness.create('/ruta-que-no-existe');

    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
