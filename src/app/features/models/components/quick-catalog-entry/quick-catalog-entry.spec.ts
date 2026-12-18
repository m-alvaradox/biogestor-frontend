import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionRequirement, userAllows } from '../../../../core/auth/permissions';
import { QuickCatalogEntry } from './quick-catalog-entry';

describe('QuickCatalogEntry', () => {
  const granted = signal<string[]>([]);

  beforeEach(() => {
    granted.set([]);
    TestBed.configureTestingModule({
      imports: [QuickCatalogEntry],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            allows: (requirement: PermissionRequirement) =>
              userAllows({ is_superuser: false, permissions: granted() }, requirement),
          },
        },
      ],
    });
  });

  it('hides creation without permission and sends a permitted subtype with its parent', () => {
    const fixture = TestBed.createComponent(QuickCatalogEntry);
    fixture.componentRef.setInput('category', 'model_subtype');
    fixture.componentRef.setInput('label', 'Crear subtipo');
    fixture.componentRef.setInput('parentId', 'type-id');
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const created = vi.fn();
    component.created.subscribe(created);
    expect(fixture.nativeElement.querySelector('button')).toBeNull();

    component.name.set('Temporal');
    component.save();
    http.expectNone('/api/v1/catalogs/model_subtype/');

    granted.set(['catalogs.create_inline']);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button').textContent).toContain('Crear subtipo');
    component.save();
    const request = http.expectOne('/api/v1/catalogs/model_subtype/');
    expect(request.request.body).toEqual({ name: 'Temporal', parent_id: 'type-id' });
    const entry = { id: 'subtype-id', name: 'Temporal', parent_id: 'type-id' };
    request.flush(entry);
    expect(created).toHaveBeenCalledWith(entry);
    http.verify();
  });
});
