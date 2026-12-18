import {
  Directive,
  TemplateRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';

import { AuthService } from '../../core/auth/auth.service';
import { PermissionRequirement } from '../../core/auth/permissions';

@Directive({
  selector: '[appHasPermission]',
})
export class HasPermission {
  private readonly authService = inject(AuthService);
  private readonly templateRef = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);

  readonly appHasPermission = input.required<PermissionRequirement>();

  private readonly allowed = computed(() => this.authService.allows(this.appHasPermission()));

  constructor() {
    effect(() => {
      const allowed = this.allowed();
      const rendered = this.viewContainer.length > 0;

      if (allowed && !rendered) {
        this.viewContainer.createEmbeddedView(this.templateRef);
      } else if (!allowed && rendered) {
        this.viewContainer.clear();
      }
    });
  }
}
