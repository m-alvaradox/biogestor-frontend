import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { firstAllowedRoute } from '../navigation/navigation';
import { AuthService } from './auth.service';
import { PermissionRequirement } from './permissions';

export const permissionGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const permission = route.data['permission'] as PermissionRequirement | undefined;

  return authService.restoreSession().pipe(
    map((restored) => {
      if (!restored) {
        return router.parseUrl('/login');
      }

      if (permission !== undefined && authService.allows(permission)) {
        return true;
      }

      return router.parseUrl(firstAllowedRoute((required) => authService.allows(required)));
    }),
  );
};

export const landingGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService
    .restoreSession()
    .pipe(
      map((restored) =>
        router.parseUrl(
          restored ? firstAllowedRoute((required) => authService.allows(required)) : '/login',
        ),
      ),
    );
};
