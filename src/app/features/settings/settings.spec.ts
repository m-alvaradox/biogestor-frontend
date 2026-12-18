import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthService } from '../../core/auth/auth.service';
import { Settings } from './settings';

const organizationUrl = '/api/v1/settings/organization/';
const catalogsUrl = '/api/v1/catalogs/';
const organization = { name: 'BioDynamics', updated_at: '', updated_by: null };
const type = {
  id: 'ce0fb936-89f8-4718-9d66-d41a22376553',
  category: 'model_type',
  name: 'Computacional',
  parent_id: null,
  is_active: true,
  sort_order: 10,
};
const label = {
  id: 'e3743ac8-2337-4f98-a0b7-cd36f7628801',
  category: 'dataset_type',
  name: 'Audio',
  parent_id: null,
  is_active: true,
  sort_order: 10,
};

describe('Configuración', () => {
  const allowed = signal(true);
  let fixture: ComponentFixture<Settings>;
  let page: Settings;
  let http: HttpTestingController;

  beforeEach(() => {
    allowed.set(true);
    TestBed.configureTestingModule({
      imports: [Settings],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { allows: allowed } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Settings);
    page = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function list(category = 'dataset_type', items: object[] = [label], parent?: string) {
    const request = http.expectOne(
      (req) => req.method === 'GET' && req.url === catalogsUrl + category + '/',
    );
    expect(request.request.params.get('include_inactive')).toBe('true');
    expect(request.request.params.get('type_id')).toBe(parent ?? null);
    request.flush({ items });
  }

  function ready() {
    http.expectOne(organizationUrl).flush(organization);
    list();
    fixture.detectChanges();
  }

  it('muestra la carga y guarda la organización con PATCH', () => {
    expect(fixture.nativeElement.textContent).toContain('Cargando organización');
    ready();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#organization-name');
    input.value = '  Instituto Marino  ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    const submit = input.form?.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    submit.click();
    const request = http.expectOne(organizationUrl);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ name: 'Instituto Marino' });
    request.flush({ ...organization, name: 'Instituto Marino' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Organización actualizada');
    expect(fixture.nativeElement.textContent).toContain('Instituto Marino');
  });

  it('filtra subtipos con type_id y muestra etiquetas históricas', () => {
    ready();
    page.changeCategory('model_subtype');
    fixture.detectChanges();
    list('model_subtype', []);
    list('model_type', [type]);
    page.parent.set(type.id);
    fixture.detectChanges();
    list(
      'model_subtype',
      [{ ...label, category: 'model_subtype', parent_id: type.id, is_active: false }],
      type.id,
    );
    list('model_type', [type]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Inactiva');
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Computacional');
  });

  it('no envía campos inválidos y mantiene visible un conflicto de alta', () => {
    ready();
    page.openEditor();
    page.labelForm.controls.name.setValue('   ');
    page.saveLabel();
    http.expectNone(catalogsUrl + 'dataset_type/');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ingresa un nombre');
    page.labelForm.controls.name.setValue('Audio');
    page.saveLabel();
    const request = http.expectOne(catalogsUrl + 'dataset_type/');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Audio' });
    request.flush(
      { detail: 'Ya existe una etiqueta con ese nombre.' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Ya existe',
    );
    expect(page.editorOpen()).toBe(true);
  });

  it('envía solo los cambios de la etiqueta y conserva el detalle del bloqueo al eliminar', () => {
    ready();
    const current = page.labels()[0];
    const detailUrl = catalogsUrl + 'dataset_type/' + label.id + '/';
    page.openEditor(current);
    page.labelForm.controls.is_active.setValue(false);
    page.saveLabel();
    const update = http.expectOne(detailUrl);
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual({ is_active: false });
    const inactive = { ...label, is_active: false };
    update.flush(inactive);
    fixture.detectChanges();
    list('dataset_type', [inactive]);
    fixture.detectChanges();
    page.toDelete.set(page.labels()[0]);
    page.confirmDelete();
    const removal = http.expectOne(detailUrl);
    expect(removal.request.method).toBe('DELETE');
    removal.flush(
      { detail: 'La etiqueta está en uso. Desactívala.' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('La etiqueta está en uso');
  });

  it('muestra errores de carga y permite reintentar el catálogo', () => {
    http.expectOne(organizationUrl).flush(organization);
    http
      .expectOne((req) => req.url.startsWith(catalogsUrl))
      .flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar las etiquetas');
    page.reloadCatalog();
    fixture.detectChanges();
    list();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Audio');
  });

  it('oculta los controles administrativos si el perfil pierde acceso', () => {
    ready();
    allowed.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#organization-name')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Nueva etiqueta');
    expect(fixture.nativeElement.querySelector('[aria-label="Eliminar Audio"]')).toBeNull();
  });
});
