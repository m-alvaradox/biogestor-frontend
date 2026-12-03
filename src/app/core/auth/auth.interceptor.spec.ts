import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  const authServiceMock = {
    getAccessToken: vi.fn<() => string | null>(),
  };

  beforeEach(() => {
    authServiceMock.getAccessToken.mockReset();
    authServiceMock.getAccessToken.mockReturnValue('access-token-prueba');

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: authServiceMock,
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
});
