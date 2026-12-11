import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { MlModel } from '../../models/ml-model';
import { ModelForm } from './model-form';

describe('ModelForm', () => {
  let fixture: ComponentFixture<ModelForm>;
  let component: ModelForm;
  let http: HttpTestingController;
  let router: Router;

  const catalogItems = [
    { id: 'classification-id', name: 'Clasificación', is_active: true },
    { id: 'neural-id', name: 'Neuronal', is_active: true },
    { id: 'retired-id', name: 'Tipo histórico', is_active: false },
  ];
  const subtypeItems = [
    { id: 'audio-id', name: 'Audio', parent_id: 'classification-id', is_active: true },
    { id: 'transformer-id', name: 'Transformer', parent_id: 'neural-id', is_active: true },
    { id: 'legacy-id', name: 'Legado', parent_id: 'classification-id', is_active: false },
  ];

  const existingModel: MlModel = {
    id: '6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f',
    slug: 'aquavoice',
    name: 'AquaVoice',
    type: 'classification',
    type_id: 'classification-id',
    category: 'computational',
    description: 'Modelo de clasificación acústica.',
    owner_id: 2,
    created_at: '2026-12-10T00:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModelForm],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ModelForm);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);

    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
  });

  function initialize(id?: string): void {
    if (id) {
      fixture.componentRef.setInput('id', id);
    }

    fixture.detectChanges();

    respondCatalog();
    http.expectOne('/api/v1/users/').flush([
      { id: 2, name: 'Ana Lima' },
      { id: 3, name: 'Carlos Mora' },
    ]);

    fixture.detectChanges();
  }

  function respondCatalog(): void {
    http
      .expectOne('/api/v1/catalogs/model_type/?include_inactive=true')
      .flush({ items: catalogItems });
    http
      .expectOne('/api/v1/catalogs/model_subtype/?include_inactive=true')
      .flush({ items: subtypeItems });
  }

  function fillRequired(): void {
    component.form.patchValue({
      name: 'AquaVoice',
      slug: 'aquavoice',
      type_id: 'classification-id',
    });
  }

  it('should display the registration form', () => {
    initialize();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Registrar modelo');

    expect(component.isEdit()).toBe(false);
  });

  it('should load available owners', () => {
    initialize();

    expect(component.owners().length).toBe(2);
    expect(component.ownersState()).toBe('ready');
    expect(component.form.controls.owner_id.enabled).toBe(true);
  });

  it('should reject an empty form', () => {
    initialize();
    component.save();
    fixture.detectChanges();

    expect(component.form.invalid).toBe(true);
    expect(component.errorFor('name')).toBe('Este campo es obligatorio.');
    expect(component.errorFor('slug')).toBe('Este campo es obligatorio.');

    http.expectNone('/api/v1/models/');
  });

  it('should reject a whitespace-only name', () => {
    initialize();
    fillRequired();

    component.form.controls.name.setValue('   ');
    component.save();

    expect(component.errorFor('name')).toBe('Este campo es obligatorio.');

    http.expectNone('/api/v1/models/');
  });

  it('should reject an invalid slug', () => {
    initialize();
    fillRequired();

    component.form.controls.slug.setValue('Aqua Voice');
    component.save();

    expect(component.errorFor('slug')).toContain('Utiliza minúsculas');

    http.expectNone('/api/v1/models/');
  });

  it('should validate maximum field lengths', () => {
    initialize();

    component.form.patchValue({
      name: 'a'.repeat(161),
      slug: 'a'.repeat(81),
      description: 'a'.repeat(2001),
    });

    component.form.markAllAsTouched();

    expect(component.errorFor('name')).toBe('Máximo 160 caracteres.');
    expect(component.errorFor('slug')).toBe('Máximo 80 caracteres.');
    expect(component.errorFor('description')).toBe('Máximo 2000 caracteres.');
  });

  it('should register a model and navigate to its detail', () => {
    initialize();
    fillRequired();

    component.form.patchValue({
      type_id: 'neural-id',
      subtype_id: 'transformer-id',
      category: 'computational',
      owner_id: 2,
      description: 'Modelo de clasificación acústica.',
    });

    component.save();

    const request = http.expectOne('/api/v1/models/');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'AquaVoice',
      slug: 'aquavoice',
      type_id: 'neural-id',
      subtype_id: 'transformer-id',
      category: 'computational',
      description: 'Modelo de clasificación acústica.',
      owner_id: 2,
    });

    expect(component.saving()).toBe(true);

    request.flush(existingModel, {
      status: 201,
      statusText: 'Created',
    });

    expect(component.saving()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/models', existingModel.id]);
  });

  it('should omit empty optional fields when creating a model', () => {
    initialize();
    fillRequired();

    component.save();

    const request = http.expectOne('/api/v1/models/');

    expect(request.request.body).toEqual({
      name: 'AquaVoice',
      slug: 'aquavoice',
      type_id: 'classification-id',
    });

    request.flush(existingModel);
  });

  it('should prevent simultaneous submissions', () => {
    initialize();
    fillRequired();

    component.save();
    component.save();

    const requests = http.match('/api/v1/models/');

    expect(requests.length).toBe(1);

    requests[0].flush(existingModel);
  });

  it('should display a duplicate slug error', () => {
    initialize();
    fillRequired();

    component.save();

    http
      .expectOne('/api/v1/models/')
      .flush(
        { detail: 'Ya existe un modelo con este slug.' },
        { status: 409, statusText: 'Conflict' },
      );

    expect(component.errorFor('slug')).toContain('Ya existe');
    expect(component.saving()).toBe(false);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('should display validation errors returned by the API', () => {
    initialize();
    fillRequired();

    component.save();

    http.expectOne('/api/v1/models/').flush(
      {
        detail: 'Error de validación.',
        errors: [
          {
            field: '/owner_id',
            message: 'El perfil indicado debe estar activo.',
          },
        ],
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(component.errorFor('owner_id')).toBe('El perfil indicado debe estar activo.');

    expect(component.submitError()).toBe('Error de validación.');
  });

  it('should display a permission error', () => {
    initialize();
    fillRequired();

    component.save();

    http.expectOne('/api/v1/models/').flush({}, { status: 403, statusText: 'Forbidden' });

    expect(component.submitError()).toContain('no tiene permiso');
    expect(component.saving()).toBe(false);
  });

  it('should allow creation without an owner if users fail to load', () => {
    fixture.detectChanges();
    respondCatalog();

    http.expectOne('/api/v1/users/').flush({}, { status: 500, statusText: 'Server Error' });

    expect(component.ownersState()).toBe('error');
    expect(component.form.controls.owner_id.disabled).toBe(true);

    fillRequired();
    component.save();

    const request = http.expectOne('/api/v1/models/');

    expect(request.request.body).not.toHaveProperty('owner_id');

    request.flush(existingModel);
  });

  it('should load an existing model in edit mode', () => {
    initialize(existingModel.id);

    http.expectOne(`/api/v1/models/${existingModel.id}/`).flush(existingModel);

    fixture.detectChanges();

    expect(component.isEdit()).toBe(true);
    expect(component.loadState()).toBe('ready');
    expect(component.form.controls.slug.disabled).toBe(true);
    expect(component.form.controls.name.value).toBe('AquaVoice');

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Editar modelo');
  });

  it('should update a model without changing its slug', () => {
    initialize(existingModel.id);

    http.expectOne(`/api/v1/models/${existingModel.id}/`).flush(existingModel);

    component.form.controls.name.setValue('AquaVoice Updated');

    component.save();

    const request = http.expectOne(`/api/v1/models/${existingModel.id}/`);

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      name: 'AquaVoice Updated',
    });

    request.flush({
      ...existingModel,
      name: 'AquaVoice Updated',
    });

    expect(router.navigate).toHaveBeenCalledWith(['/models', existingModel.id]);
  });

  it('should filter subtypes by type and clear an incompatible historical assignment', () => {
    initialize(existingModel.id);
    http.expectOne(`/api/v1/models/${existingModel.id}/`).flush({
      ...existingModel,
      subtype_id: 'legacy-id',
    });

    expect(component.typeOptions().map((entry) => entry.id)).not.toContain('retired-id');
    expect(component.form.controls.subtype_id.value).toBe('legacy-id');
    expect(component.subtypeOptions().map((entry) => entry.id)).toEqual(['audio-id', 'legacy-id']);

    component.form.controls.type_id.setValue('neural-id');
    expect(component.form.controls.subtype_id.value).toBe('');
    expect(component.subtypeOptions().map((entry) => entry.id)).toEqual(['transformer-id']);

    component.save();
    const request = http.expectOne(`/api/v1/models/${existingModel.id}/`);
    expect(request.request.body).toEqual({
      name: existingModel.name,
      type_id: 'neural-id',
      subtype_id: null,
    });
    request.flush(existingModel);
  });

  it('should send null when clearing optional fields', () => {
    initialize(existingModel.id);

    http.expectOne(`/api/v1/models/${existingModel.id}/`).flush(existingModel);

    component.form.controls.category.setValue('');
    component.form.controls.category.markAsDirty();

    component.form.controls.description.setValue('');
    component.form.controls.description.markAsDirty();

    component.form.controls.owner_id.setValue(null);
    component.form.controls.owner_id.markAsDirty();

    component.save();

    const request = http.expectOne(`/api/v1/models/${existingModel.id}/`);

    expect(request.request.body.category).toBeNull();
    expect(request.request.body.description).toBeNull();
    expect(request.request.body.owner_id).toBeNull();

    request.flush(existingModel);
  });

  it('should handle a model that does not exist', () => {
    initialize(existingModel.id);

    http
      .expectOne(`/api/v1/models/${existingModel.id}/`)
      .flush({}, { status: 404, statusText: 'Not Found' });

    fixture.detectChanges();

    expect(component.loadState()).toBe('not-found');
    expect(fixture.nativeElement.textContent).toContain('No se encontró el modelo solicitado.');
  });
});
