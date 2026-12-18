import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';

import { AuthService, StaleSessionError } from './auth.service';

const PUBLIC_AUTH_URLS = [
  '/api/v1/auth/csrf/',
  '/api/v1/auth/login/',
  '/api/v1/auth/refresh/',
  '/api/v1/auth/logout/',
];

function withToken(request: HttpRequest<unknown>, accessToken: string): HttpRequest<unknown> {
  return request.clone({
    setHeaders: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const accessToken = authService.getAccessToken();

  const isApiRequest = request.url.startsWith('/api/v1/');
  const isPublicAuthRequest = PUBLIC_AUTH_URLS.includes(request.url);

  if (
    !accessToken ||
    !isApiRequest ||
    isPublicAuthRequest ||
    request.headers.has('Authorization')
  ) {
    return next(request);
  }

  const session = authService.sessionId();

  return next(withToken(request, accessToken)).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        authService.sessionId() !== session
      ) {
        return throwError(() => error);
      }

      return authService.refresh().pipe(
        catchError((refreshError: unknown) => {
          if (!(refreshError instanceof StaleSessionError)) {
            void router.navigateByUrl('/login');
          }
          return throwError(() => error);
        }),
        switchMap((renewedToken) => next(withToken(request, renewedToken))),
      );
    }),
  );
};
