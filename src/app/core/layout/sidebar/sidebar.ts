import { Component, inject, signal, computed } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../auth/auth.service';

interface NavigationItem {
  label: string;
  route: string;
  icon: string;
}

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.authService.user;

  readonly isLoggingOut = signal(false);
  readonly logoutError = signal<string | null>(null);

  readonly initials = computed(() => {
    const name = this.user()?.name;

    if (!name) {
      return 'U';
    }

    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('');
  });

  readonly roleLabel = computed(() => {
    const role = this.user()?.role;

    if (role === 'administrator') {
      return 'Administrador';
    }

    return role || 'Sin perfil';
  });

  readonly navigationItems: NavigationItem[] = [
    {
      label: 'Panel Principal',
      route: '/dashboard',
      icon: 'layout-dashboard',
    },
    {
      label: 'Datasets',
      route: '/datasets',
      icon: 'database',
    },
    {
      label: 'Modelos',
      route: '/models',
      icon: 'brain',
    },
    {
      label: 'Versiones',
      route: '/model-versions',
      icon: 'git-branch',
    },
    {
      label: 'Experimentos',
      route: '/experiments',
      icon: 'activity',
    },
    {
      label: 'Observaciones',
      route: '/observations',
      icon: 'message-square',
    },
    {
      label: 'Usuarios',
      route: '/users',
      icon: 'users',
    },
    {
      label: 'Integraciones',
      route: '/integrations',
      icon: 'plug',
    },
    {
      label: 'Configuración',
      route: '/settings',
      icon: 'settings',
    },
  ];

  logout(): void {
    if (this.isLoggingOut()) {
      return;
    }

    this.isLoggingOut.set(true);
    this.logoutError.set(null);

    this.authService
      .logout()
      .pipe(finalize(() => this.isLoggingOut.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigate(['/login'], {
            replaceUrl: true,
          });
        },
        error: () => {
          this.logoutError.set('No se pudo cerrar la sesión. Inténtalo nuevamente.');
        },
      });
  }
}
