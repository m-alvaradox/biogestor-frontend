import { TestBed } from '@angular/core/testing';
import { provideHttpClient, HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { AuthService } from './auth.service';
import { AuthUser } from './auth.models';

const MOCK_USER: AuthUser = {
  id: 5,
  name: 'Ana Lima',
  email: 'ana.lima@example.com',
  role: 'administrator',
  dept: 'Investigación',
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
});
