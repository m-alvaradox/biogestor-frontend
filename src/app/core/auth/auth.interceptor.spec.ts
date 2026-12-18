import { TestBed } from '@angular/core/testing';
import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService, StaleSessionError } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  const authServiceMock = {
    getAccessToken: vi.fn<() => string | null>(),
    refresh: vi.fn(),
    sessionId: vi.fn<() => number>(),
  };

  const routerMock = {
    navigateByUrl: vi.fn(),
  };

  beforeEach(() => {
    authServiceMock.getAccessToken.mockReset();
    authServiceMock.getAccessToken.mockReturnValue('access-token-prueba');
    authServiceMock.refresh.mockReset();
    authServiceMock.sessionId.mockReset();
    authServiceMock.sessionId.mockReturnValue(1);
    routerMock.navigateByUrl.mockReset();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
        {
          provide: Router,
          useValue: routerMock,
        },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe adjuntar el token a las peticiones de datasets', () => {
    http.get('/api/v1/datasets/').subscribe();

    const request = httpMock.expectOne('/api/v1/datasets/');

    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token-prueba');

    request.flush([]);
  });

  it('debe adjuntar el token al endpoint del usuario autenticado', () => {
    http.get('/api/v1/auth/me/').subscribe();

    const request = httpMock.expectOne('/api/v1/auth/me/');

    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token-prueba');

    request.flush({});
  });

  it('debe respetar el token que ya trae la petición sin renovar ante un 401', () => {
    const errors: HttpErrorResponse[] = [];

    http
      .get('/api/v1/auth/me/', { headers: { Authorization: 'Bearer access-renovado' } })
      .subscribe({ error: (error: HttpErrorResponse) => errors.push(error) });

    const request = httpMock.expectOne('/api/v1/auth/me/');

    expect(request.request.headers.get('Authorization')).toBe('Bearer access-renovado');

    request.flush({ detail: 'Token inválido' }, { status: 401, statusText: 'Unauthorized' });

    expect(errors[0]?.status).toBe(401);
    expect(authServiceMock.refresh).not.toHaveBeenCalled();
  });

  it('no debe adjuntar el token cuando no hay sesión', () => {
    authServiceMock.getAccessToken.mockReturnValue(null);

    http.get('/api/v1/datasets/').subscribe();

    const request = httpMock.expectOne('/api/v1/datasets/');

    expect(request.request.headers.has('Authorization')).toBe(false);

    request.flush([]);
  });

  it('no debe enviar el token a servicios externos', () => {
    const url = 'https://example.com/api/v1/datasets/';

    http.get(url).subscribe();

    const request = httpMock.expectOne(url);

    expect(request.request.headers.has('Authorization')).toBe(false);

    request.flush({});
  });

  it.each(['csrf', 'login', 'refresh', 'logout'])(
    'no debe adjuntar el token al endpoint público %s',
    (endpoint) => {
      const url = `/api/v1/auth/${endpoint}/`;

      http.request(endpoint === 'csrf' ? 'GET' : 'POST', url).subscribe();

      const request = httpMock.expectOne(url);

      expect(request.request.headers.has('Authorization')).toBe(false);

      request.flush({});
    },
  );

  it('debe renovar el token y repetir la petición tras un 401', () => {
    authServiceMock.refresh.mockReturnValue(of('access-renovado'));

    const responses: unknown[] = [];

    http.get('/api/v1/datasets/').subscribe((response) => responses.push(response));

    httpMock
      .expectOne('/api/v1/datasets/')
      .flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });

    const retried = httpMock.expectOne('/api/v1/datasets/');

    expect(retried.request.headers.get('Authorization')).toBe('Bearer access-renovado');

    retried.flush([{ id: 1 }]);

    expect(authServiceMock.refresh).toHaveBeenCalledTimes(1);
    expect(responses).toEqual([[{ id: 1 }]]);
    expect(routerMock.navigateByUrl).not.toHaveBeenCalled();
  });

  it('no debe renovar un 401 que llega después de cambiar de sesión', () => {
    const errors: HttpErrorResponse[] = [];

    http
      .patch('/api/v1/datasets/7/', { name: 'A' })
      .subscribe({ error: (error: HttpErrorResponse) => errors.push(error) });
    authServiceMock.sessionId.mockReturnValue(2);
    httpMock
      .expectOne('/api/v1/datasets/7/')
      .flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });

    httpMock.expectNone('/api/v1/datasets/7/');
    expect(errors[0]?.status).toBe(401);
    expect(authServiceMock.refresh).not.toHaveBeenCalled();
    expect(routerMock.navigateByUrl).not.toHaveBeenCalled();
  });

  it('no debe redirigir a /login si falla una renovación de una sesión anterior', () => {
    authServiceMock.refresh.mockReturnValue(throwError(() => new StaleSessionError()));
    const errors: HttpErrorResponse[] = [];

    http
      .get('/api/v1/datasets/')
      .subscribe({ error: (error: HttpErrorResponse) => errors.push(error) });
    httpMock
      .expectOne('/api/v1/datasets/')
      .flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });

    httpMock.expectNone('/api/v1/datasets/');
    expect(errors[0]?.status).toBe(401);
    expect(routerMock.navigateByUrl).not.toHaveBeenCalled();
  });

  it('debe redirigir a /login si la renovación falla', () => {
    authServiceMock.refresh.mockReturnValue(throwError(() => new Error('refresh')));

    const receivedErrors: HttpErrorResponse[] = [];

    http.get('/api/v1/datasets/').subscribe({
      error: (error: HttpErrorResponse) => receivedErrors.push(error),
    });

    httpMock
      .expectOne('/api/v1/datasets/')
      .flush({ detail: 'Token vencido' }, { status: 401, statusText: 'Unauthorized' });

    httpMock.expectNone('/api/v1/datasets/');
    expect(receivedErrors[0]?.status).toBe(401);
    expect(routerMock.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('no debe renovar más de una vez por petición', () => {
    authServiceMock.refresh.mockReturnValue(of('access-renovado'));

    const receivedErrors: HttpErrorResponse[] = [];

    http.get('/api/v1/datasets/').subscribe({
      error: (error: HttpErrorResponse) => receivedErrors.push(error),
    });

    httpMock
      .expectOne('/api/v1/datasets/')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    httpMock
      .expectOne('/api/v1/datasets/')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(authServiceMock.refresh).toHaveBeenCalledTimes(1);
    expect(receivedErrors[0]?.status).toBe(401);
  });

  it('no debe renovar ante errores distintos de 401', () => {
    const receivedErrors: HttpErrorResponse[] = [];

    http.get('/api/v1/datasets/').subscribe({
      error: (error: HttpErrorResponse) => receivedErrors.push(error),
    });

    httpMock.expectOne('/api/v1/datasets/').flush(null, { status: 403, statusText: 'Forbidden' });

    expect(authServiceMock.refresh).not.toHaveBeenCalled();
    expect(receivedErrors[0]?.status).toBe(403);
  });
});
