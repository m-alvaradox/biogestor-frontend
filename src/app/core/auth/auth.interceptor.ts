import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';

import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);

  const accessToken = authService.getAccessToken();

  const isApiRequest = request.url.startsWith('/api/v1/');
  const isPublicAuthRequest = [
    '/api/v1/auth/csrf/',
    '/api/v1/auth/login/',
    '/api/v1/auth/refresh/',
    '/api/v1/auth/logout/',
  ].includes(request.url);

  if (!accessToken || !isApiRequest || isPublicAuthRequest) {
    return next(request);
  }

  const authenticatedRequest = request.clone({
    setHeaders: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  return next(authenticatedRequest);
};
