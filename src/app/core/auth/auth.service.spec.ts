import { TestBed } from '@angular/core/testing';
import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { AuthUser } from './auth.models';

const MOCK_USER: AuthUser = {
  id: 5,
  name: 'Ana Lima',
  email: 'ana.lima@example.com',
  role: 'administrator',
  dept: 'Investigación',
  is_superuser: false,
  permissions: ['datasets.view', 'models.create'],
};

const CREDENTIALS = {
  username: 'analima',
  password: 'clave-de-prueba',
};

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AuthService, provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function authenticate(): void {
    service.login(CREDENTIALS).subscribe();

    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });

    httpMock.expectOne('/api/v1/auth/login/').flush({
      access: 'access-token-prueba',
      user: MOCK_USER,
    });
  }

  it('debe iniciar sin una sesión autenticada', () => {
    expect(service.getAccessToken()).toBeNull();
    expect(service.user()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });

  it('debe preparar CSRF antes de enviar credenciales', () => {
    service.login(CREDENTIALS).subscribe();

    const csrfRequest = httpMock.expectOne('/api/v1/auth/csrf/');

    expect(csrfRequest.request.method).toBe('GET');
    expect(csrfRequest.request.withCredentials).toBe(true);

    httpMock.expectNone('/api/v1/auth/login/');

    csrfRequest.flush({ csrf_token: 'csrf-prueba' });

    const loginRequest = httpMock.expectOne('/api/v1/auth/login/');

    expect(loginRequest.request.method).toBe('POST');
    expect(loginRequest.request.withCredentials).toBe(true);
    expect(loginRequest.request.body).toEqual(CREDENTIALS);

    loginRequest.flush({
      access: 'access-token-prueba',
      user: MOCK_USER,
    });
  });

  it('debe conservar el access token y el usuario en memoria', () => {
    authenticate();

    expect(service.getAccessToken()).toBe('access-token-prueba');
    expect(service.user()).toEqual(MOCK_USER);
    expect(service.isAuthenticated()).toBe(true);
  });

  it('no debe guardar tokens en el almacenamiento del navegador', () => {
    const localSpy = vi.spyOn(localStorage, 'setItem');
    const sessionSpy = vi.spyOn(sessionStorage, 'setItem');

    try {
      authenticate();

      expect(localSpy).not.toHaveBeenCalled();
      expect(sessionSpy).not.toHaveBeenCalled();
    } finally {
      localSpy.mockRestore();
      sessionSpy.mockRestore();
    }
  });

  it('debe manejar credenciales incorrectas', () => {
    const receivedErrors: HttpErrorResponse[] = [];

    service.login(CREDENTIALS).subscribe({
      error: (error: HttpErrorResponse) => {
        receivedErrors.push(error);
      },
    });

    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });

    httpMock.expectOne('/api/v1/auth/login/').flush(
      { detail: 'Usuario o contraseña incorrectos.' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    expect(receivedErrors).toHaveLength(1);
    expect(receivedErrors[0]?.status).toBe(401);
    expect(service.getAccessToken()).toBeNull();
    expect(service.user()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });

  it('no debe enviar el login si falla CSRF', () => {
    const receivedErrors: HttpErrorResponse[] = [];

    service.login(CREDENTIALS).subscribe({
      error: (error: HttpErrorResponse) => {
        receivedErrors.push(error);
      },
    });

    httpMock.expectOne('/api/v1/auth/csrf/').flush(
      { detail: 'Error al preparar CSRF' },
      {
        status: 500,
        statusText: 'Internal Server Error',
      },
    );

    httpMock.expectNone('/api/v1/auth/login/');

    expect(receivedErrors[0]?.status).toBe(500);
    expect(service.isAuthenticated()).toBe(false);
  });

  it('no debe conceder permisos sin una sesión', () => {
    expect(service.allows('datasets.view')).toBe(false);
  });

  it('debe aplicar los permisos efectivos del usuario autenticado', () => {
    authenticate();

    expect(service.allows('datasets.view')).toBe(true);
    expect(service.allows('datasets.delete')).toBe(false);
    expect(service.allows(['datasets.view', 'models.create'])).toBe(true);
    expect(service.allows(['datasets.delete', 'models.create'])).toBe(false);
    expect(service.allows('superuser')).toBe(false);
  });

  it('debe retirar los permisos al limpiar la sesión', () => {
    authenticate();
    service.clearSession();

    expect(service.allows('datasets.view')).toBe(false);
  });

  it('debe limpiar el estado de autenticación', () => {
    authenticate();

    service.clearSession();

    expect(service.getAccessToken()).toBeNull();
    expect(service.user()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });

  it('debe cerrar sesión y limpiar el estado local', () => {
    authenticate();

    service.logout().subscribe();

    const csrfRequest = httpMock.expectOne('/api/v1/auth/csrf/');

    expect(csrfRequest.request.method).toBe('GET');
    expect(csrfRequest.request.withCredentials).toBe(true);

    csrfRequest.flush({ csrf_token: 'csrf-prueba' });

    const logoutRequest = httpMock.expectOne('/api/v1/auth/logout/');

    expect(logoutRequest.request.method).toBe('POST');
    expect(logoutRequest.request.withCredentials).toBe(true);

    logoutRequest.flush(null, {
      status: 204,
      statusText: 'No Content',
    });

    expect(service.getAccessToken()).toBeNull();
    expect(service.user()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });

  it('debe conservar la sesión si el logout falla', () => {
    authenticate();

    const receivedErrors: HttpErrorResponse[] = [];

    service.logout().subscribe({
      error: (error: HttpErrorResponse) => {
        receivedErrors.push(error);
      },
    });

    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });

    httpMock.expectOne('/api/v1/auth/logout/').flush(
      { detail: 'Error del servidor' },
      {
        status: 500,
        statusText: 'Internal Server Error',
      },
    );

    expect(receivedErrors[0]?.status).toBe(500);
    expect(service.isAuthenticated()).toBe(true);
    expect(service.user()).toEqual(MOCK_USER);
  });

  it('no debe enviar logout si falla la preparación CSRF', () => {
    authenticate();

    service.logout().subscribe({
      error: () => undefined,
    });

    httpMock.expectOne('/api/v1/auth/csrf/').flush(null, {
      status: 500,
      statusText: 'Internal Server Error',
    });

    httpMock.expectNone('/api/v1/auth/logout/');

    expect(service.isAuthenticated()).toBe(true);
  });

  function expectRefresh(): void {
    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });

    const refreshRequest = httpMock.expectOne('/api/v1/auth/refresh/');

    expect(refreshRequest.request.method).toBe('POST');
    expect(refreshRequest.request.withCredentials).toBe(true);

    refreshRequest.flush({ access: 'access-renovado' });
  }

  it('debe renovar el access token con la cookie de refresh', () => {
    const tokens: string[] = [];

    service.refresh().subscribe((token) => tokens.push(token));

    expectRefresh();
    const profileRequest = httpMock.expectOne('/api/v1/auth/me/');
    expect(profileRequest.request.headers.get('Authorization')).toBe('Bearer access-renovado');
    profileRequest.flush({ ...MOCK_USER, permissions: ['datasets.view'] });

    expect(service.allows('models.create')).toBe(false);
    expect(service.allows('datasets.view')).toBe(true);
    expect(tokens).toEqual(['access-renovado']);
    expect(service.getAccessToken()).toBe('access-renovado');
  });

  it('debe compartir una misma renovación entre peticiones simultáneas', () => {
    const tokens: string[] = [];

    service.refresh().subscribe((token) => tokens.push(token));
    service.refresh().subscribe((token) => tokens.push(token));

    expectRefresh();
    httpMock.expectOne('/api/v1/auth/me/').flush(MOCK_USER);

    expect(tokens).toEqual(['access-renovado', 'access-renovado']);
  });

  it('debe limpiar la sesión si la renovación falla', () => {
    authenticate();

    const receivedErrors: HttpErrorResponse[] = [];

    service.refresh().subscribe({
      error: (error: HttpErrorResponse) => receivedErrors.push(error),
    });

    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });
    httpMock
      .expectOne('/api/v1/auth/refresh/')
      .flush({ detail: 'Sesión inválida' }, { status: 401, statusText: 'Unauthorized' });

    expect(receivedErrors[0]?.status).toBe(401);
    expect(service.isAuthenticated()).toBe(false);
  });

  it('debe restaurar la sesión tras recargar la página', () => {
    const results: boolean[] = [];

    service.restoreSession().subscribe((result) => results.push(result));

    expectRefresh();
    httpMock.expectOne('/api/v1/auth/me/').flush(MOCK_USER);

    expect(results).toEqual([true]);
    expect(service.user()).toEqual(MOCK_USER);
    expect(service.isAuthenticated()).toBe(true);
  });

  it('no debe renovar si la sesión ya está activa', () => {
    authenticate();

    const results: boolean[] = [];

    service.restoreSession().subscribe((result) => results.push(result));

    httpMock.expectNone('/api/v1/auth/refresh/');
    expect(results).toEqual([true]);
  });

  it('debe indicar que no hay sesión si la renovación falla', () => {
    const results: boolean[] = [];

    service.restoreSession().subscribe((result) => results.push(result));

    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });
    httpMock
      .expectOne('/api/v1/auth/refresh/')
      .flush({ detail: 'Sesión inválida' }, { status: 401, statusText: 'Unauthorized' });

    httpMock.expectNone('/api/v1/auth/me/');
    expect(results).toEqual([false]);
    expect(service.isAuthenticated()).toBe(false);
  });

  it('debe limpiar la sesión si no se puede obtener el usuario', () => {
    const results: boolean[] = [];

    service.restoreSession().subscribe((result) => results.push(result));

    expectRefresh();
    httpMock.expectOne('/api/v1/auth/me/').flush(null, { status: 500, statusText: 'Error' });

    expect(results).toEqual([false]);
    expect(service.getAccessToken()).toBeNull();
  });

  it('debe descartar una renovación que responde después de cerrar la sesión', () => {
    authenticate();

    const errors: unknown[] = [];
    service.refresh().subscribe({ error: (error: unknown) => errors.push(error) });
    expectRefresh();
    const profileRequest = httpMock.expectOne('/api/v1/auth/me/');

    service.clearSession();
    profileRequest.flush(MOCK_USER);

    expect(errors).toHaveLength(1);
    expect(service.getAccessToken()).toBeNull();
    expect(service.user()).toBeNull();
  });

  it('no debe reutilizar una renovación pendiente de la sesión anterior', () => {
    authenticate();

    service.refresh().subscribe({ error: () => undefined });
    expectRefresh();
    const staleProfile = httpMock.expectOne('/api/v1/auth/me/');

    service.clearSession();
    authenticate();
    staleProfile.flush({ ...MOCK_USER, permissions: [] });

    expect(service.getAccessToken()).toBe('access-token-prueba');
    expect(service.user()).toEqual(MOCK_USER);
  });
});

describe('AuthService con el interceptor', () => {
  let service: AuthService;
  let http: HttpClient;
  let httpMock: HttpTestingController;
  const router = { navigateByUrl: vi.fn() };

  beforeEach(() => {
    router.navigateByUrl.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
      ],
    });

    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('no debe repetir la petición si la renovación responde después de cerrar la sesión', () => {
    service.login(CREDENTIALS).subscribe();
    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });
    httpMock
      .expectOne('/api/v1/auth/login/')
      .flush({ access: 'access-token-prueba', user: MOCK_USER });

    const errors: HttpErrorResponse[] = [];
    http
      .get('/api/v1/datasets/')
      .subscribe({ error: (error: HttpErrorResponse) => errors.push(error) });
    httpMock
      .expectOne('/api/v1/datasets/')
      .flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });

    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });
    httpMock.expectOne('/api/v1/auth/refresh/').flush({ access: 'access-renovado' });
    const profileRequest = httpMock.expectOne('/api/v1/auth/me/');

    service.clearSession();
    profileRequest.flush(MOCK_USER);

    httpMock.expectNone('/api/v1/datasets/');
    expect(errors[0]?.status).toBe(401);
    expect(service.isAuthenticated()).toBe(false);
  });

  function signIn(access: string, user: AuthUser): void {
    service.login(CREDENTIALS).subscribe();
    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });
    httpMock.expectOne('/api/v1/auth/login/').flush({ access, user });
  }

  it('no debe repetir con la sesión nueva una petición de la sesión anterior', () => {
    signIn('access-a', MOCK_USER);
    const errors: HttpErrorResponse[] = [];
    http
      .patch('/api/v1/datasets/7/', { name: 'A' })
      .subscribe({ error: (error: HttpErrorResponse) => errors.push(error) });
    const staleRequest = httpMock.expectOne('/api/v1/datasets/7/');

    service.clearSession();
    signIn('access-b', { ...MOCK_USER, id: 6 });
    staleRequest.flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });

    httpMock.expectNone('/api/v1/auth/refresh/');
    httpMock.expectNone('/api/v1/datasets/7/');
    expect(errors[0]?.status).toBe(401);
    expect(service.getAccessToken()).toBe('access-b');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('no debe enviar a /login la sesión nueva si falla una renovación anterior', () => {
    signIn('access-a', MOCK_USER);
    http.get('/api/v1/datasets/').subscribe({ error: () => undefined });
    httpMock
      .expectOne('/api/v1/datasets/')
      .flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });
    httpMock.expectOne('/api/v1/auth/refresh/').flush({ access: 'access-renovado' });
    const staleProfile = httpMock.expectOne('/api/v1/auth/me/');

    service.clearSession();
    signIn('access-b', { ...MOCK_USER, id: 6 });
    staleProfile.flush(MOCK_USER);

    httpMock.expectNone('/api/v1/datasets/');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(service.getAccessToken()).toBe('access-b');
    expect(service.user()?.id).toBe(6);
  });

  it('no debe enviar a /login la sesión nueva si la renovación anterior responde con error', () => {
    signIn('access-a', MOCK_USER);
    http.get('/api/v1/datasets/').subscribe({ error: () => undefined });
    httpMock
      .expectOne('/api/v1/datasets/')
      .flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne('/api/v1/auth/csrf/').flush({ csrf_token: 'csrf-prueba' });
    httpMock.expectOne('/api/v1/auth/refresh/').flush({ access: 'access-renovado' });
    const staleProfile = httpMock.expectOne('/api/v1/auth/me/');

    service.clearSession();
    signIn('access-b', { ...MOCK_USER, id: 6 });
    staleProfile.flush(null, { status: 500, statusText: 'Error' });

    httpMock.expectNone('/api/v1/datasets/');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(service.getAccessToken()).toBe('access-b');
    expect(service.user()?.id).toBe(6);
  });
});
