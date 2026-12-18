import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';

import { MlModel, MlModelPage } from '../../models/ml-model';
import { ModelList } from './model-list';
import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionRequirement, userAllows } from '../../../../core/auth/permissions';

const MODELS_URL = '/api/v1/models/';
const USERS_URL = '/api/v1/users/';

describe('ModelList', () => {
  let fixture: ComponentFixture<ModelList>;
  let http: HttpTestingController;

  const aquaVoice: MlModel = {
    id: '6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f',
    slug: 'aquavoice',
    name: 'AquaVoice',
    type: 'classification',
    type_name: 'Computacional',
    subtype_name: 'Clasificación',
    owner_id: 3,
    created_at: '2026-11-20T15:30:00.000Z',
  };

  const shrimpCount: MlModel = {
    id: '0a9b8c7d-6e5f-4a3b-2c1d-0e9f8a7b6c5d',
    slug: 'shrimp-count',
    name: 'ShrimpCount',
    type: 'regression',
    created_at: '2026-11-18T10:00:00.000Z',
  };

  const granted = signal<string[]>([]);

  beforeEach(async () => {
    granted.set([]);

    await TestBed.configureTestingModule({
      imports: [ModelList],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            allows: (requirement: PermissionRequirement) =>
              userAllows({ is_superuser: false, permissions: granted() }, requirement),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ModelList);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/catalogs/model_type/?include_inactive=true').flush({
      items: [{ id: 'neural-id', name: 'Neuronal', is_active: false }],
    });
  });

  afterEach(() => {
    http.verify();
  });

  function respondUsers(): void {
    http.expectOne(USERS_URL).flush([{ id: 3, name: 'Dra. Ana Lima' }]);
  }

  it('should display a catalog name for a model without a legacy type', () => {
    respondUsers();
    respond({
      items: [{ ...aquaVoice, type: null, type_id: 'neural-id', type_name: undefined }],
      next_cursor: null,
    });
    expect(rows()[0].textContent).toContain('Neuronal');
  });

  function respond(page: MlModelPage): void {
    http.expectOne((req) => req.url === MODELS_URL).flush(page);
    fixture.detectChanges();
  }

  function rows(): HTMLTableRowElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
  }

  function text(): string {
    return fixture.nativeElement.textContent;
  }

  function loadMoreButton(): HTMLButtonElement | null {
    return fixture.nativeElement.querySelector('.load-more button');
  }

  function registerModelLink(): HTMLAnchorElement | null {
    return fixture.nativeElement.querySelector('a[href="/models/new"]');
  }

  it('should show a loading message while the catalog is requested', () => {
    expect(text()).toContain('Cargando modelos...');

    respondUsers();
    respond({ items: [], next_cursor: null });
  });

  it('should show the empty state when no models are registered', () => {
    respondUsers();
    respond({ items: [], next_cursor: null });

    expect(text()).toContain('No hay modelos registrados');
    expect(loadMoreButton()).toBeNull();
  });

  it('should render one row per model with its labels and owner name', () => {
    respondUsers();
    respond({ items: [aquaVoice, shrimpCount], next_cursor: null });

    const [first, second] = rows();

    expect(rows().length).toBe(2);
    expect(first.textContent).toContain('AquaVoice');
    expect(first.textContent).toContain('aquavoice');
    expect(first.textContent).toContain('Clasificación');
    expect(first.textContent).toContain('Computacional');
    expect(fixture.nativeElement.textContent).not.toContain('Categoría');
    expect(first.textContent).toContain('Dra. Ana Lima');
    expect(first.textContent).toContain('20/11/2026');
    expect(second.textContent).toContain('Regresión');
    expect(second.textContent).toContain('—');
  });

  it('should keep the catalog when the users request fails', () => {
    http.expectOne(USERS_URL).flush(null, { status: 403, statusText: 'Forbidden' });
    respond({ items: [aquaVoice], next_cursor: null });

    expect(rows()[0].textContent).toContain('AquaVoice');
    expect(rows()[0].textContent).not.toContain('Dra. Ana Lima');
  });

  it('should link each model name to its detail page', () => {
    respondUsers();
    respond({ items: [aquaVoice], next_cursor: null });

    const link: HTMLAnchorElement = rows()[0].querySelector('a.model-name')!;

    expect(link.getAttribute('href')).toBe(`/models/${aquaVoice.id}`);
  });

  it('should show the registration action for administrators', () => {
    granted.set(['models.create']);
    respondUsers();
    respond({ items: [], next_cursor: null });

    expect(registerModelLink()).not.toBeNull();
  });

  it('should hide the registration action without permission', () => {
    granted.set([]);
    respondUsers();
    respond({ items: [], next_cursor: null });

    expect(registerModelLink()).toBeNull();
  });

  it('should append the next page when "Cargar más" is clicked', () => {
    respondUsers();
    respond({ items: [aquaVoice], next_cursor: 'next-page' });

    loadMoreButton()!.click();
    const request = http.expectOne((req) => req.url === MODELS_URL);
    expect(request.request.params.get('cursor')).toBe('next-page');
    request.flush({ items: [shrimpCount], next_cursor: null });
    fixture.detectChanges();

    expect(rows().length).toBe(2);
    expect(loadMoreButton()).toBeNull();
  });

  it('should keep the loaded models when the next page fails', () => {
    respondUsers();
    respond({ items: [aquaVoice], next_cursor: 'next-page' });

    loadMoreButton()!.click();
    http
      .expectOne((req) => req.url === MODELS_URL)
      .flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(rows().length).toBe(1);
    expect(text()).toContain('No se pudieron cargar más modelos.');
    expect(loadMoreButton()).not.toBeNull();
  });

  it('should show the permission message from the API on 403', () => {
    respondUsers();
    http
      .expectOne((req) => req.url === MODELS_URL)
      .flush(
        { detail: 'El catálogo de modelos requiere un perfil de administrador activo.' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();

    expect(text()).toContain('requiere un perfil de administrador activo');
  });

  it('should show an error and retry the request', () => {
    respondUsers();
    http
      .expectOne((req) => req.url === MODELS_URL)
      .flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(text()).toContain('No se pudo cargar el catálogo de modelos.');

    fixture.nativeElement.querySelector('button').click();
    respond({ items: [aquaVoice], next_cursor: null });

    expect(rows().length).toBe(1);
  });
});
