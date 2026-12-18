import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';

import { Sidebar } from './sidebar';
import { AuthService } from '../../auth/auth.service';
import { AuthUser } from '../../auth/auth.models';
import { PermissionRequirement, userAllows } from '../../auth/permissions';

describe('Sidebar', () => {
  let component: Sidebar;
  let fixture: ComponentFixture<Sidebar>;
  let router: Router;

  const mockUser: AuthUser = {
    id: 5,
    name: 'Ana Lima',
    email: 'ana.lima@example.com',
    role: 'administrator',
    dept: 'Investigación',
    is_superuser: true,
    permissions: [],
  };

  const user = signal<AuthUser | null>(mockUser);

  const authServiceMock = {
    user: user.asReadonly(),
    allows: (requirement: PermissionRequirement) => userAllows(user(), requirement),
    logout: vi.fn(),
  };

  beforeEach(async () => {
    user.set(mockUser);

    authServiceMock.logout.mockReset();
    authServiceMock.logout.mockReturnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [Sidebar],
      providers: [
        provideRouter([
          {
            path: 'dashboard',
            component: Sidebar,
          },
        ]),
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Sidebar);
    component = fixture.componentInstance;

    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display only the seven current navigation options', () => {
    const links: HTMLAnchorElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('nav[aria-label="Navegación principal"] a'),
    );

    expect(links.length).toBe(7);

    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Panel Principal',
      'Datasets',
      'Modelos',
      'Experimentos',
      'Usuarios',
      'Integraciones',
      'Configuración',
    ]);
  });

  it('should show only the modules allowed by the effective permissions', () => {
    user.set({
      ...mockUser,
      is_superuser: false,
      permissions: ['datasets.view', 'models.view', 'integrations.view'],
    });
    fixture.detectChanges();

    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('nav a'));

    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Datasets',
      'Modelos',
      'Integraciones',
    ]);
  });

  it('should hide every module without a session', () => {
    user.set(null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('nav a').length).toBe(0);
  });

  it('should link Dashboard and Datasets to their routes', () => {
    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('nav a'));

    expect(links[0].getAttribute('href')).toBe('/dashboard');
    expect(links[1].getAttribute('href')).toBe('/datasets');
  });

  it('should use the official integrations route', () => {
    const integrationLink: HTMLAnchorElement | undefined = Array.from(
      fixture.nativeElement.querySelectorAll('nav a') as HTMLAnchorElement[],
    ).find((link) => link.textContent?.trim() === 'Integraciones');

    expect(integrationLink).toBeDefined();
    expect(integrationLink?.getAttribute('href')).toBe('/integrations');
  });

  it('should highlight the active Dashboard route', async () => {
    await router.navigateByUrl('/dashboard');
    fixture.detectChanges();
    await fixture.whenStable();

    const dashboardLink: HTMLAnchorElement = fixture.nativeElement.querySelector('nav a');

    expect(dashboardLink.classList.contains('active')).toBe(true);
  });

  it('debe mostrar el nombre del usuario autenticado', () => {
    const name = fixture.nativeElement.querySelector('.user-name');

    expect(name.textContent.trim()).toBe('Ana Lima');
  });

  it('debe mostrar las iniciales del usuario', () => {
    expect(component.initials()).toBe('AL');
  });

  it('debe mostrar el rol Administrador', () => {
    expect(component.roleLabel()).toBe('Administrador');
  });

  it('debe mostrar valores por defecto sin usuario', () => {
    user.set(null);
    fixture.detectChanges();

    expect(component.initials()).toBe('U');
    expect(component.roleLabel()).toBe('Sin perfil');

    const name = fixture.nativeElement.querySelector('.user-name');

    expect(name.textContent.trim()).toBe('Usuario');
  });

  it('debe conservar un rol diferente de administrador', () => {
    user.set({
      ...mockUser,
      role: 'researcher',
    });

    expect(component.roleLabel()).toBe('researcher');
  });

  it('debe cerrar sesión y redirigir al login', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.logout-button');

    button.click();

    expect(authServiceMock.logout).toHaveBeenCalledOnce();

    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });

    expect(component.isLoggingOut()).toBe(false);
  });

  it('debe evitar solicitudes simultáneas de logout', () => {
    const pending = new Subject<void>();

    authServiceMock.logout.mockReturnValue(pending.asObservable());

    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.logout();
    component.logout();

    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.logout-button');

    expect(component.isLoggingOut()).toBe(true);
    expect(button.disabled).toBe(true);
    expect(authServiceMock.logout).toHaveBeenCalledOnce();

    pending.next(undefined);
    pending.complete();

    expect(component.isLoggingOut()).toBe(false);
    expect(navigate).toHaveBeenCalledOnce();
  });

  it('debe mostrar un error si falla el cierre de sesión', () => {
    authServiceMock.logout.mockReturnValue(throwError(() => new Error('Error de conexión')));

    const navigate = vi.spyOn(router, 'navigate');

    component.logout();
    fixture.detectChanges();

    expect(component.logoutError()).toBe('No se pudo cerrar la sesión. Inténtalo nuevamente.');

    expect(component.isLoggingOut()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();

    const error = fixture.nativeElement.querySelector('.logout-error');

    expect(error.textContent).toContain('No se pudo cerrar la sesión');
  });
});
