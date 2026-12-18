import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthService } from '../../core/auth/auth.service';
import { PermissionRequirement, userAllows } from '../../core/auth/permissions';
import { HasPermission } from './has-permission';

@Component({
  imports: [HasPermission],
  template: `
    <button *appHasPermission="'datasets.delete'" class="single">Eliminar</button>
    <a *appHasPermission="allOf" class="all">Gestionar</a>
  `,
})
class Host {
  readonly allOf = ['models.create', 'models.update'];
}

describe('HasPermission', () => {
  const granted = signal<string[]>([]);
  let fixture: ComponentFixture<Host>;

  beforeEach(async () => {
    granted.set([]);

    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        {
          provide: AuthService,
          useValue: {
            allows: (requirement: PermissionRequirement) =>
              userAllows({ is_superuser: false, permissions: granted() }, requirement),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  function element(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  it('should not render protected content without permission', () => {
    expect(element('.single')).toBeNull();
    expect(element('.all')).toBeNull();
  });

  it('should render content when the permission is granted', () => {
    granted.set(['datasets.delete']);
    fixture.detectChanges();

    expect(element('.single')?.textContent).toBe('Eliminar');
    expect(element('.all')).toBeNull();
  });

  it('should render content only when every required permission is granted', () => {
    granted.set(['models.update']);
    fixture.detectChanges();

    expect(element('.all')).toBeNull();

    granted.set(['models.create', 'models.update']);
    fixture.detectChanges();

    expect(element('.all')).not.toBeNull();
  });

  it('should remove the content once when the permission is revoked', () => {
    granted.set(['datasets.delete']);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.single').length).toBe(1);

    granted.set([]);
    fixture.detectChanges();

    expect(element('.single')).toBeNull();
  });
});
