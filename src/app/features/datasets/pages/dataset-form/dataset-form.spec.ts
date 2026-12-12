import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { DatasetDetail } from '../../models/dataset';
import { DatasetForm } from './dataset-form';

function respondCatalog(http: HttpTestingController): void {
  const types = [
    ['audio', 'Audio'],
    ['image', 'Imagen'],
    ['video', 'Video'],
    ['csv', 'CSV'],
    ['text', 'Texto'],
    ['other', 'Otro'],
  ];
  const statuses = [
    ['active', 'Activo'],
    ['processing', 'Procesando'],
    ['archived', 'Archivado'],
    ['error', 'Error'],
  ];
  for (const [category, labels] of [
    ['dataset_type', types],
    ['dataset_status', statuses],
  ] as const) {
    http.expectOne(`/api/v1/catalogs/${category}/?include_inactive=true`).flush({
      items: [
        ...labels.map(([code, name]) => ({
          id: `${code}-id`,
          legacy_code: code,
          name,
          is_active: true,
        })),
        { id: `${category}-retired`, name: 'Histórico', is_active: false },
      ],
    });
  }
}

describe('DatasetForm', () => {
  let fixture: ComponentFixture<DatasetForm>;
  let component: DatasetForm;
  let http: HttpTestingController;
  let router: Router;
  let ownersRequest: TestRequest;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DatasetForm],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DatasetForm);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    respondCatalog(http);
    ownersRequest = http.expectOne('/api/v1/users/');
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
  });

  function element<T extends HTMLElement>(selector: string): T {
    return fixture.nativeElement.querySelector(selector);
  }

  function submit(): void {
    element<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function loadOwners(): void {
    ownersRequest.flush([
      { id: 2, name: 'Dra. Ana Lima' },
      { id: 3, name: 'Ing. Carlos Mora' },
    ]);
    fixture.detectChanges();
  }

  function fillRequired(): void {
    component.form.patchValue({ name: '  Lote de audio de tilapia 002  ', type: 'audio' });
  }

  function addMetadata(
    key: string,
    valueType: 'string' | 'number' | 'boolean' | 'list' | 'object' | 'null' | 'date' | 'datetime',
    value = '',
  ): void {
    component.addMetadataField();
    const row = component.metadataFields.at(component.metadataFields.length - 1);
    row.patchValue({ key, value_type: valueType, value });
  }

  it('should display the registration title and breadcrumb', () => {
    expect(element('h1').textContent?.trim()).toBe('Registrar nuevo conjunto');
    expect(element('.breadcrumb a').getAttribute('href')).toBe('/datasets');
  });

  it('should offer every dataset type and default the status to active', () => {
    const types = Array.from(element<HTMLSelectElement>('#type').options).map((option) =>
      option.textContent?.trim(),
    );

    expect(types).toEqual([
      'Selecciona un tipo...',
      'Audio',
      'Imagen',
      'Video',
      'CSV',
      'Texto',
      'Otro',
    ]);
    expect(component.form.controls.status.value).toBe('active');
  });

  it('should send the UUIDs of newly created catalog labels', () => {
    fillRequired();
    component.selectNewType({
      id: 'new-type-id',
      category: 'dataset_type',
      name: 'Telemetría',
      parent_id: null,
      is_active: true,
      sort_order: 0,
    });
    component.selectNewStatus({
      id: 'new-status-id',
      category: 'dataset_status',
      name: 'Validado',
      parent_id: null,
      is_active: true,
      sort_order: 0,
    });
    submit();

    const request = http.expectOne('/api/v1/datasets/');
    expect(request.request.body).toMatchObject({
      type_id: 'new-type-id',
      status_id: 'new-status-id',
    });
    expect(request.request.body).not.toHaveProperty('type');
    expect(request.request.body).not.toHaveProperty('status');
    request.flush({ id: 4, name: 'Lote de audio de tilapia 002' });
  });

  it('should keep the researcher select disabled while the users load', () => {
    const owner = element<HTMLSelectElement>('#owner');

    expect(ownersRequest.request.method).toBe('GET');
    expect(owner.disabled).toBe(true);
    expect(owner.selectedOptions[0].textContent?.trim()).toBe('Cargando investigadores...');
  });

  it('should list the active users as researchers once they load', () => {
    loadOwners();

    const owner = element<HTMLSelectElement>('#owner');
    const options = Array.from(owner.options).map((option) => option.textContent?.trim());

    expect(owner.disabled).toBe(false);
    expect(options).toEqual(['Sin asignar', 'Dra. Ana Lima', 'Ing. Carlos Mora']);
    expect(component.form.controls.owner.value).toBeNull();
  });

  it('should tell the user when there are no active researchers', () => {
    ownersRequest.flush([]);
    fixture.detectChanges();

    expect(element('#owner-hint').textContent).toContain('No hay investigadores activos');
  });

  it('should disable the researcher select and still save when the users fail to load', () => {
    ownersRequest.flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(element<HTMLSelectElement>('#owner').disabled).toBe(true);
    expect(element('#owner-hint').textContent).toContain(
      'No se pudo cargar la lista de investigadores.',
    );

    fillRequired();
    submit();

    const request = http.expectOne('/api/v1/datasets/');
    expect(request.request.body.owner).toBeNull();
    request.flush({ id: 9, name: 'Lote de audio de tilapia 002' });
  });

  it('should send the selected researcher id as owner', () => {
    loadOwners();
    fillRequired();
    const owner = element<HTMLSelectElement>('#owner');
    owner.value = owner.options[2].value;
    owner.dispatchEvent(new Event('change'));
    submit();

    const request = http.expectOne('/api/v1/datasets/');
    expect(request.request.body.owner).toBe(3);
    request.flush({ id: 9, name: 'Lote de audio de tilapia 002' });
  });

  it('should not send the form and show errors when required fields are empty', () => {
    submit();

    expect(fixture.nativeElement.textContent).toContain('Este campo es obligatorio.');
    expect(element('.submit-error').textContent).toContain('Revisa los campos marcados');
    expect(fixture.nativeElement.querySelectorAll('.field-error').length).toBe(2);
  });

  it('should validate name length', () => {
    component.form.patchValue({
      name: 'a'.repeat(151),
    });
    component.form.markAllAsTouched();
    fixture.detectChanges();

    expect(component.errorFor('name')).toBe('Máximo 150 caracteres.');
  });

  it('should reject invalid references when registering a dataset', () => {
    fillRequired();
    component.form.controls.storage_uri.setValue('https:///example.org');
    component.form.controls.storage_uri.markAsTouched();
    submit();

    expect(component.errorFor('storage_uri')).toBe(
      'Introduce una referencia HTTPS o s3:// válida.',
    );
    http.expectNone('/api/v1/datasets/');
  });

  it('should omit historical fields when registering a dataset', () => {
    fillRequired();
    component.form.patchValue({ storage_uri: 's3://biogestor-data/audio/002/' });
    submit();

    const request = http.expectOne('/api/v1/datasets/');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Lote de audio de tilapia 002',
      type: 'audio',
      status: 'active',
      description: null,
      owner: null,
      storage_uri: 's3://biogestor-data/audio/002/',
    });
    expect(request.request.body).not.toHaveProperty('species');
    expect(request.request.body).not.toHaveProperty('farm');
    expect(request.request.body).not.toHaveProperty('pool');
    expect(request.request.body).not.toHaveProperty('capture_date');
    expect(request.request.body).not.toHaveProperty('license');
    expect(request.request.body).not.toHaveProperty('type_metadata');
    expect(request.request.body).not.toHaveProperty('storage');
    expect(request.request.body).not.toHaveProperty('metadata');
    expect(element<HTMLButtonElement>('button[type="submit"]').disabled).toBe(true);

    request.flush({ id: 9, name: 'Lote de audio de tilapia 002' });

    expect(router.navigate).toHaveBeenCalledWith(['/datasets', 9], {
      state: { createdDataset: 'Lote de audio de tilapia 002' },
    });
  });

  it('should send custom metadata with its JSON types', () => {
    fillRequired();
    addMetadata('Código', 'string', '001');
    addMetadata('Muestras', 'number', '1500');
    addMetadata('Activo', 'boolean', 'false');
    addMetadata('Etiquetas', 'list', '["noche", "lluvia"]');
    addMetadata('Dimensiones', 'object', '{"filas": 4, "columnas": 2}');
    addMetadata('Nota', 'null');
    submit();

    const request = http.expectOne('/api/v1/datasets/');
    expect(request.request.body.metadata).toEqual({
      Código: '001',
      Muestras: 1500,
      Activo: false,
      Etiquetas: ['noche', 'lluvia'],
      Dimensiones: { filas: 4, columnas: 2 },
      Nota: null,
    });
    request.flush({ id: 9, name: 'Lote de audio de tilapia 002' });
  });

  it('should reject empty and duplicate metadata names', () => {
    fillRequired();
    addMetadata('', 'string', 'valor');
    addMetadata('Especie', 'string', 'Tilapia');
    addMetadata('Especie', 'number', '2');
    submit();

    http.expectNone('/api/v1/datasets/');
    expect(component.metadataFieldError(0)).toBe('Indica el nombre del campo.');
    expect(component.metadataFieldError(2)).toBe('Este nombre ya está en la lista.');
  });

  it('should submit temporal metadata with explicit types and preserve the offset', () => {
    fillRequired();
    addMetadata('Capture', 'date', '2024-02-29');
    addMetadata('Recorded', 'datetime', '2024-02-29T14:30:42.123456-05:00');
    addMetadata('Legacy', 'string', '2024-02-29');
    fixture.detectChanges();

    expect(element<HTMLInputElement>('input[formControlName="value"]').type).toBe('date');
    submit();

    const request = http.expectOne('/api/v1/datasets/');
    expect(request.request.body.metadata).toEqual({
      Capture: '2024-02-29',
      Recorded: '2024-02-29T14:30:42.123456-05:00',
      Legacy: '2024-02-29',
    });
    expect(request.request.body.metadata_types).toEqual({ Capture: 'date', Recorded: 'datetime' });
    request.flush({ id: 9, name: 'Lote de audio de tilapia 002' });
  });

  it('should reject impossible dates and datetimes without offsets', () => {
    fillRequired();
    addMetadata('Capture', 'date', '2026-02-29');
    addMetadata('Recorded', 'datetime', '2024-02-29T14:30');
    submit();

    http.expectNone('/api/v1/datasets/');
    expect(component.metadataFieldError(0)).toBe('Introduce una fecha válida.');
    expect(component.metadataFieldError(1)).toContain('desfase horario');
  });

  it('should reject invalid JSON metadata values', () => {
    fillRequired();
    addMetadata('Configuración', 'object', '{invalido');
    submit();

    http.expectNone('/api/v1/datasets/');
    expect(component.metadataFieldError(0)).toBe('Introduce JSON válido.');
  });

  it('should show field and general errors returned by the API', () => {
    fillRequired();
    submit();

    http.expectOne('/api/v1/datasets/').flush(
      {
        name: ['Asegúrese de que este campo no tenga más de 150 caracteres.'],
        owner: ['Clave primaria "99" inválida - objeto no existe.'],
        storage_uri: ['Referencia no válida.'],
        metadata: ['Los nombres de campo de metadata deben ser texto no vacío.'],
        __all__: ['Ya existe un dataset con esta referencia de S3.'],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(component.errorFor('name')).toBe(
      'Asegúrese de que este campo no tenga más de 150 caracteres.',
    );
    expect(component.errorFor('storage_uri')).toBe('Referencia no válida.');
    expect(component.errorFor('owner')).toBe('Clave primaria "99" inválida - objeto no existe.');
    expect(element('.submit-error').textContent).toContain(
      'Ya existe un dataset con esta referencia de S3.',
    );
    expect(element('[aria-labelledby="metadata-title"] .field-error').textContent).toContain(
      'Los nombres de campo de metadata deben ser texto no vacío.',
    );
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('should clear API errors once the user edits the form', () => {
    fillRequired();
    submit();
    http
      .expectOne('/api/v1/datasets/')
      .flush({ name: ['Nombre no válido.'] }, { status: 400, statusText: 'Bad Request' });

    component.form.controls.name.setValue('Otro nombre');

    expect(component.errorFor('name')).toBe('');
  });

  it('should show a generic message when the server fails', () => {
    fillRequired();
    submit();

    http.expectOne('/api/v1/datasets/').flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(element('.submit-error').textContent).toContain('No se pudo registrar el dataset.');
    expect(element<HTMLButtonElement>('button[type="submit"]').disabled).toBe(false);
  });

  it('should link the cancel button back to the catalog', () => {
    const cancel = element('.actions-card .btn-secondary');

    expect(cancel.textContent?.trim()).toBe('Cancelar');
    expect(cancel.getAttribute('href')).toBe('/datasets');
  });

  it('should not render historical fields', () => {
    expect(element('#species')).toBeNull();
    expect(element('#farm')).toBeNull();
    expect(element('#pool')).toBeNull();
    expect(element('#capture_date')).toBeNull();
    expect(element('#license')).toBeNull();
    expect(element('#file_format')).toBeNull();
    expect(element('#size_bytes')).toBeNull();
    expect(element('#file_count')).toBeNull();
    expect(element('[formArrayName="custom_fields"]')).toBeNull();
  });
});

describe('DatasetForm in edit mode', () => {
  let fixture: ComponentFixture<DatasetForm>;
  let component: DatasetForm;
  let http: HttpTestingController;
  let router: Router;

  const historicalMetadata = JSON.parse(
    '{"código":"001"," código ":"valor histórico","__proto__":{"nested":"propio"},"activo":false,"lista":[1,"false",null]}',
  ) as DatasetDetail['metadata'];

  const detail: DatasetDetail = {
    id: 5,
    name: 'Cantos de tilapia',
    type: 'audio',
    status: 'processing',
    owner: { id: 3, name: 'Ing. Carlos Mora' },
    created_at: '2026-10-20T15:30:00Z',
    description: 'Grabaciones nocturnas',
    metadata: historicalMetadata,
    species: 'Tilapia',
    farm: 'Granja Norte',
    pool: null,
    capture_date: '2026-10-01',
    type_metadata: { sample_rate: 44100, hydrophone_depth: 2, tags: ['noche', 'lluvia'] },
    storage: {
      s3_uri: 's3://biogestor/datasets/5/',
      file_format: '.WAV',
      size_bytes: 1024,
      file_count: 12,
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DatasetForm],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DatasetForm);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.componentRef.setInput('id', '5');
    fixture.detectChanges();
    respondCatalog(http);
    http.expectOne('/api/v1/users/').flush([
      { id: 2, name: 'Dra. Ana Lima' },
      { id: 3, name: 'Ing. Carlos Mora' },
    ]);
  });

  afterEach(() => {
    http.verify();
  });

  function element<T extends HTMLElement>(selector: string): T {
    return fixture.nativeElement.querySelector(selector);
  }

  function loadDataset(dataset: DatasetDetail = detail): void {
    http.expectOne('/api/v1/datasets/5/').flush(dataset);
    fixture.detectChanges();
  }

  it('keeps an inactive assigned catalog label and omits it when editing the name', () => {
    loadDataset({ ...detail, type: null, type_id: 'dataset_type-retired' });
    const type = element<HTMLSelectElement>('#type');
    expect(type.value).toBe('dataset_type-retired');
    expect(type.selectedOptions[0].textContent).toContain('Histórico (inactivo)');
    component.form.controls.name.setValue('Nombre actualizado');

    element<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    const request = http.expectOne('/api/v1/datasets/5/');
    expect(request.request.body).toEqual({ name: 'Nombre actualizado' });
    request.flush({ id: 5, name: 'Nombre actualizado' });
  });

  function submit(): void {
    element<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('should show a loading message and hide the form until the dataset arrives', () => {
    expect(element('.state-card').textContent).toContain('Cargando dataset...');
    expect(element<HTMLFormElement>('form').hidden).toBe(true);

    loadDataset();

    expect(element('.state-card')).toBeNull();
    expect(element<HTMLFormElement>('form').hidden).toBe(false);
  });

  it('should display the edit title and a breadcrumb back to the dataset', () => {
    loadDataset();

    const links = fixture.nativeElement.querySelectorAll('.breadcrumb a');

    expect(element('h1').textContent?.trim()).toBe('Editar conjunto');
    expect(links[1].textContent.trim()).toBe('Cantos de tilapia');
    expect(links[1].getAttribute('href')).toBe('/datasets/5');
    expect(element('button[type="submit"]').textContent?.trim()).toBe('Guardar cambios');
  });

  it('should fill the form with the current values of the dataset', () => {
    loadDataset();

    const value = component.form.getRawValue();

    expect(value.name).toBe('Cantos de tilapia');
    expect(value.type).toBe('audio');
    expect(value.status).toBe('processing');
    expect(value.owner).toBe(3);
    expect(value.description).toBe('Grabaciones nocturnas');
    expect(value.storage_uri).toBe('s3://biogestor/datasets/5/');
    expect(value.metadata_fields.slice(0, 5)).toEqual([
      { key: 'código', value_type: 'string', value: '001' },
      { key: ' código ', value_type: 'string', value: 'valor histórico' },
      {
        key: '__proto__',
        value_type: 'object',
        value: JSON.stringify({ nested: 'propio' }, null, 2),
      },
      { key: 'activo', value_type: 'boolean', value: 'false' },
      {
        key: 'lista',
        value_type: 'list',
        value: JSON.stringify([1, 'false', null], null, 2),
      },
    ]);
    expect(component.form.pristine).toBe(true);
  });

  it('should send only the changed name and return to the detail', () => {
    loadDataset();

    component.form.controls.name.setValue('Cantos de tilapia v2');
    submit();

    const request = http.expectOne('/api/v1/datasets/5/');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ name: 'Cantos de tilapia v2' });

    request.flush({ ...detail, name: 'Cantos de tilapia v2', owner: 3 });

    expect(router.navigate).toHaveBeenCalledWith(['/datasets', 5], {
      state: { updatedDataset: 'Cantos de tilapia v2' },
    });
  });

  it('should omit unchanged metadata when another field changes', () => {
    loadDataset();

    component.form.controls.name.setValue('Cantos de tilapia v2');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      name: 'Cantos de tilapia v2',
    });
  });

  it('should send the complete metadata object when one key changes', () => {
    loadDataset();

    component.metadataFields.at(0).controls.value.setValue('002');
    submit();

    const body = http.expectOne('/api/v1/datasets/5/').request.body;
    expect(body.metadata).toEqual(
      JSON.parse(
        '{"código":"002"," código ":"valor histórico","__proto__":{"nested":"propio"},"activo":false,"lista":[1,"false",null]}',
      ),
    );
    expect(Object.hasOwn(body.metadata, '__proto__')).toBe(true);
  });

  it('should reopen temporal types and preserve historical strings when changing a type', () => {
    loadDataset({
      ...detail,
      metadata: { capture: '2024-02-29', historical: '2024-02-29' },
      metadata_types: { capture: 'date' },
    });
    expect(component.metadataFields.getRawValue()).toEqual([
      { key: 'capture', value_type: 'date', value: '2024-02-29' },
      { key: 'historical', value_type: 'string', value: '2024-02-29' },
    ]);

    component.metadataFields.at(0).controls.value_type.setValue('string');
    submit();
    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({ metadata_types: {} });
  });

  it('should reject exact duplicate keys and names containing only spaces', () => {
    loadDataset();

    component.addMetadataField();
    component.metadataFields.at(5).patchValue({ key: 'código', value_type: 'string', value: 'x' });
    component.addMetadataField();
    component.metadataFields.at(6).patchValue({ key: '   ', value_type: 'string', value: 'x' });
    submit();

    http.expectNone('/api/v1/datasets/5/');
    expect(component.metadataFieldError(5)).toBe('Este nombre ya está en la lista.');
    expect(component.metadataFieldError(6)).toBe('Indica el nombre del campo.');
  });

  it('should send an empty metadata object when the last row is deleted', () => {
    loadDataset({
      ...detail,
      metadata: { species: 'Tilapia' },
    });

    component.removeMetadataField(0);
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({ metadata: {} });
  });

  it('should not send unchanged fields when the status is null', () => {
    loadDataset({ ...detail, status: null });

    expect(element<HTMLSelectElement>('#status').selectedOptions[0].textContent?.trim()).toBe(
      'Sin estado',
    );

    submit();

    const body = http.expectOne('/api/v1/datasets/5/').request.body;
    expect(body).toEqual({});
  });

  it('should send a description when the user writes one', () => {
    loadDataset();

    component.form.controls.description.setValue('Grabaciones nocturnas v2');
    submit();

    const body = http.expectOne('/api/v1/datasets/5/').request.body;
    expect(body).toEqual({ description: 'Grabaciones nocturnas v2' });
  });

  it('should explicitly send null when the user clears the description', () => {
    loadDataset();

    component.form.controls.description.setValue('');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      description: null,
    });
  });

  it('should send only storage_uri when the reference changes', () => {
    loadDataset();

    component.form.controls.storage_uri.setValue('s3://biogestor/datasets/5/v2/');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      storage_uri: 's3://biogestor/datasets/5/v2/',
    });
  });

  it('should allow editing other fields while preserving an invalid historical reference', () => {
    loadDataset({
      ...detail,
      storage_uri: 'http://legacy.example/data',
    });

    expect(component.form.controls.storage_uri.value).toBe('http://legacy.example/data');
    expect(component.form.controls.storage_uri.valid).toBe(true);

    component.form.controls.name.setValue('Cantos de tilapia v2');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      name: 'Cantos de tilapia v2',
    });
  });

  it('should allow editing metadata while preserving an invalid historical reference', () => {
    loadDataset({
      ...detail,
      storage_uri: 'http://legacy.example/data',
    });

    component.metadataFields.at(0).controls.value.setValue('002');
    submit();

    const body = http.expectOne('/api/v1/datasets/5/').request.body;
    expect(body).not.toHaveProperty('storage_uri');
    expect(body.metadata.código).toBe('002');
  });

  it('should reject a replacement but allow restoring the invalid historical reference', () => {
    loadDataset({
      ...detail,
      storage_uri: 'http://legacy.example/data',
    });

    component.form.controls.storage_uri.setValue('javascript:alert(1)');
    component.form.controls.storage_uri.markAsTouched();
    expect(component.form.invalid).toBe(true);

    component.form.controls.storage_uri.setValue('http://legacy.example/data');
    expect(component.form.valid).toBe(true);

    component.form.controls.name.setValue('Cantos de tilapia v2');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      name: 'Cantos de tilapia v2',
    });
  });

  it('should send a valid replacement for an invalid historical reference', () => {
    loadDataset({
      ...detail,
      storage_uri: 'http://legacy.example/data',
    });

    component.form.controls.storage_uri.setValue('https://drive.google.com/file/d/replacement');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      storage_uri: 'https://drive.google.com/file/d/replacement',
    });
  });

  it('should send storage_uri null when the reference is cleared', () => {
    loadDataset();

    component.form.controls.storage_uri.setValue('');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      storage_uri: null,
    });
  });

  it('should respect an explicit null storage_uri instead of the legacy alias', () => {
    loadDataset({ ...detail, storage_uri: null });

    expect(component.form.controls.storage_uri.value).toBeNull();

    component.form.controls.name.setValue('Cantos de tilapia v2');
    submit();

    expect(http.expectOne('/api/v1/datasets/5/').request.body).toEqual({
      name: 'Cantos de tilapia v2',
    });
  });

  it('should use the legacy alias only when storage_uri is absent', () => {
    loadDataset({
      ...detail,
      storage_uri: undefined,
      storage: { ...detail.storage, s3_uri: 'http://legacy.example/alias' },
    });

    expect(component.form.controls.storage_uri.value).toBe('http://legacy.example/alias');
    expect(component.form.controls.storage_uri.valid).toBe(true);
  });

  it('should reject invalid reference schemes', () => {
    loadDataset();
    component.form.patchValue({ name: 'Dataset', type: 'audio' });

    for (const reference of [
      'javascript:alert(1)',
      'data:text/plain,test',
      'file:///tmp/data',
      'http://example.com/data',
      'https://user:password@example.com/data',
    ]) {
      component.form.controls.storage_uri.setValue(reference);
      component.form.controls.storage_uri.markAsTouched();
      expect(component.form.controls.storage_uri.errors).toEqual({ invalidStorageUri: true });
      expect(component.errorFor('storage_uri')).toBe(
        'Introduce una referencia HTTPS o s3:// válida.',
      );
    }
    submit();

    http.expectNone('/api/v1/datasets/');
  });

  it('should link the cancel button back to the dataset detail', () => {
    loadDataset();

    expect(element('.actions-card a').getAttribute('href')).toBe('/datasets/5');
  });

  it('should show a not found message when the dataset does not exist', () => {
    http
      .expectOne('/api/v1/datasets/5/')
      .flush({ detail: 'No encontrado.' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(element('.state-card').textContent).toContain('No se encontró el dataset solicitado.');
    expect(element<HTMLFormElement>('form').hidden).toBe(true);
  });

  it('should tell the user when the dataset was deleted before saving', () => {
    loadDataset();

    submit();
    http
      .expectOne('/api/v1/datasets/5/')
      .flush({ detail: 'No encontrado.' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(element('.submit-error').textContent).toContain('El dataset ya no existe.');
  });
});
