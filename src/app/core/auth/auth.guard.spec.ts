import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { AuthService } from './auth.service';
import { authGuard } from './auth.guard';

@Component({ template: '<h1>Protegida</h1>' })
class ProtectedPage {}

@Component({ template: '<h1>Login</h1>' })
class LoginPage {}

describe('authGuard', () => {
  const authServiceMock = {
    restoreSession: vi.fn(),
  };

  beforeEach(() => {
    authServiceMock.restoreSession.mockReset();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: LoginPage },
          { path: 'datasets', component: ProtectedPage, canActivate: [authGuard] },
        ]),
        { provide: AuthService, useValue: authServiceMock },
      ],
    });
  });

  it('debe permitir la navegación con una sesión válida', async () => {
    authServiceMock.restoreSession.mockReturnValue(of(true));

    const harness = await RouterTestingHarness.create('/datasets');

    expect(TestBed.inject(Router).url).toBe('/datasets');
    expect(harness.routeNativeElement?.textContent).toContain('Protegida');
  });

  it('debe redirigir a /login sin una sesión válida', async () => {
    authServiceMock.restoreSession.mockReturnValue(of(false));

    const harness = await RouterTestingHarness.create('/datasets');

    expect(TestBed.inject(Router).url).toBe('/login');
    expect(harness.routeNativeElement?.textContent).toContain('Login');
  });
});
