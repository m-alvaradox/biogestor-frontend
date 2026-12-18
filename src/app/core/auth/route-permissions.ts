import { effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';

import { firstAllowedRoute } from '../navigation/navigation';
import { AuthService } from './auth.service';
import { PermissionRequirement } from './permissions';

export function revalidateRouteOnPermissionChange(): void {
  const authService = inject(AuthService);
  const router = inject(Router);

  effect(() => {
    if (!authService.user()) {
      return;
    }

    untracked(() => {
      let route = router.routerState.snapshot.root;
      while (route.firstChild) {
        route = route.firstChild;
      }

      const permission = route.data['permission'] as PermissionRequirement | undefined;
      if (permission === undefined || authService.allows(permission)) {
        return;
      }

      void router.navigateByUrl(firstAllowedRoute((required) => authService.allows(required)));
    });
  });
}
