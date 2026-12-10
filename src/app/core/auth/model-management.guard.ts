import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { AuthService } from './auth.service';

export const modelManagementGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.restoreSession().pipe(
    map((restored) => {
      if (!restored) {
        return router.createUrlTree(['/login']);
      }

      return authService.canManageModels() ? true : router.createUrlTree(['/models']);
    }),
  );
};
