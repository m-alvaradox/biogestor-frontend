import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { ModelVersionForm } from './model-version-form';

describe('ModelVersionForm', () => {
  let fixture: ComponentFixture<ModelVersionForm>;
  let component: ModelVersionForm;
  let http: HttpTestingController;
  let router: Router;

  const modelId = '6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f';
  const datasetVersionId = 'ab54e8e4-187a-4222-8222-e5bee2e3b5dc';
  const statusId = 'c73a2146-d0ea-482a-a648-6f64171294c5';

  const model = {
    id: modelId,
    slug: 'aquavoice',
    name: 'AquaVoice',
    type: 'classification',
    created_at: '2026-12-10T00:00:00Z',
  };

  const dataset = {
    id: 42,
    name: 'Grabaciones acústicas',
    type: 'audio',
    status: 'active',
    owner: null,
    created_at: '2026-12-10T00:00:00Z',
  };

  const datasetVersion = {
    id: datasetVersionId,
    dataset_id: 42,
    version_number: 1,
    version_label: 'dataset-v1',
    storage_uri: 's3://biogestor-seed/datasets/42/v1/manifest.json',
    checksum: 'b'.repeat(64),
    metadata: {},
    created_by_id: 1,
    created_at: '2026-12-10T00:00:00Z',
  };

  const artifactUri = 's3://biogestor-seed/models/aquavoice/v1/model.bin';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModelVersionForm],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ModelVersionForm);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);

    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentRef.setInput('id', modelId);
    fixture.detectChanges();
    http.expectOne('/api/v1/catalogs/model_status/?include_inactive=false').flush({
      items: [{ id: statusId, name: 'En revisión', is_active: true }],
    });
  });

  afterEach(() => {
    http.verify();
  });

  function loadInitialData(): void {
    http.expectOne(`/api/v1/models/${modelId}/`).flush(model);

    http
      .expectOne(
        (request) => request.url === '/api/v1/datasets/' && request.params.get('page') === '1',
      )
      .flush({
        count: 1,
        next: null,
        previous: null,
        results: [dataset],
      });

    fixture.detectChanges();
  }

  function selectDataset(index = 0): void {
    const usage = component.usages.at(index);

    usage.controls.dataset_id.setValue(42);
    component.onDatasetChange(usage);

    http
      .expectOne(
        (request) =>
          request.url === '/api/v1/datasets/42/versions/' && request.params.get('limit') === '20',
      )
      .flush({
        items: [datasetVersion],
        next_cursor: null,
      });

    fixture.detectChanges();
  }

  function fillRequired(): void {
    component.form.patchValue({
      version_label: 'revision-diciembre',
      artifact_uri: artifactUri,
      checksum: 'a'.repeat(64),
    });

    selectDataset();

    component.usages.at(0).controls.dataset_version_id.setValue(datasetVersionId);
  }

  function expectVersionRequest() {
    return http.expectOne(`/api/v1/models/${modelId}/versions/`);
  }

  it('should display the form after loading the model', () => {
    loadInitialData();

    expect(component.loadState()).toBe('ready');
    expect(component.model()?.name).toBe('AquaVoice');
    expect(component.usages.length).toBe(1);

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain(
      'Registrar nueva versión',
    );
  });

  it('should add and remove dataset usages', () => {
    loadInitialData();

    component.addUsage();
    expect(component.usages.length).toBe(2);

    component.removeUsage(0);
    expect(component.usages.length).toBe(1);
  });

  it('should load the versions of the selected dataset', () => {
    loadInitialData();
    selectDataset();

    const usage = component.usages.at(0);

    expect(component.usageState(usage)?.versions).toEqual([datasetVersion]);
    const options = Array.from(
      fixture.nativeElement.querySelectorAll(`#version-0 option`),
    ) as HTMLOptionElement[];
    expect(options[1].textContent?.trim()).toBe('dataset-v1');
    expect(options[1].value).toBe(datasetVersionId);
  });

  it('should reject an empty form', () => {
    loadInitialData();

    component.save();

    expect(component.form.invalid).toBe(true);
    expect(component.errorFor('version_label')).toBe('Este campo es obligatorio.');

    http.expectNone(`/api/v1/models/${modelId}/versions/`);
  });

  it('should reject an empty or overlong version label', () => {
    loadInitialData();

    component.form.controls.version_label.setValue('   ');
    component.save();

    expect(component.errorFor('version_label')).toBe('Este campo es obligatorio.');

    component.form.controls.version_label.setValue('a'.repeat(101));
    component.save();

    expect(component.errorFor('version_label')).toContain('máximo 100');

    component.form.controls.version_label.setValue(`  ${'a'.repeat(100)}  `);
    expect(component.form.controls.version_label.valid).toBe(true);
  });

  it('should accept an HTTPS artifact reference', () => {
    loadInitialData();
    fillRequired();

    component.form.controls.artifact_uri.setValue('https://example.com/model.bin');
    component.save();

    const request = http.expectOne(`/api/v1/models/${modelId}/versions/`);
    expect(request.request.body.artifact_uri).toBe('https://example.com/model.bin');
    request.flush({ id: 'version-1' });
  });

  it('should accept an S3 prefix without a version segment', () => {
    loadInitialData();
    fillRequired();

    component.form.controls.version_label.setValue('revision-2');
    component.form.controls.artifact_uri.setValue('s3://biogestor-seed/models/aquavoice/model.bin');

    component.save();

    const request = http.expectOne(`/api/v1/models/${modelId}/versions/`);
    expect(request.request.body.artifact_uri).toBe(
      's3://biogestor-seed/models/aquavoice/model.bin',
    );
    request.flush({ id: 'version-2' });
  });

  it('should reject invalid artifact reference schemes', () => {
    loadInitialData();
    fillRequired();

    for (const reference of [
      'javascript:alert(1)',
      'data:text/plain,test',
      'file:///tmp/model.bin',
      'http://example.com/model.bin',
      'https://user:password@example.com/model.bin',
    ]) {
      component.form.controls.artifact_uri.setValue(reference);
      component.form.controls.artifact_uri.markAsTouched();
      expect(component.form.controls.artifact_uri.invalid).toBe(true);
      expect(component.errorFor('artifact_uri')).toContain('referencia HTTPS o s3:// válida');
    }

    component.save();
    http.expectNone(`/api/v1/models/${modelId}/versions/`);
  });

  it('should reject an invalid checksum', () => {
    loadInitialData();
    fillRequired();

    component.form.controls.checksum.setValue('abc123');

    component.save();

    expect(component.errorFor('checksum')).toContain('64 caracteres');
  });

  it('should omit an empty checksum from the request', () => {
    loadInitialData();
    fillRequired();

    component.form.controls.checksum.setValue('');
    component.save();

    const request = expectVersionRequest();
    expect(request.request.body).not.toHaveProperty('checksum');
    request.flush({ id: 'new-version-uuid' });
  });

  it('should send a valid checksum when provided', () => {
    loadInitialData();
    fillRequired();

    component.save();

    expect(expectVersionRequest().request.body.checksum).toBe('a'.repeat(64));
  });

  it('should require at least one training dataset', () => {
    loadInitialData();
    fillRequired();

    component.usages.at(0).controls.usage_type.setValue('validation');

    component.save();

    expect(component.usagesError()).toContain('al menos un dataset de entrenamiento');
  });

  it('should reject duplicate dataset versions', () => {
    loadInitialData();
    fillRequired();

    component.addUsage();

    selectDataset(1);

    component.usages.at(1).patchValue({
      dataset_version_id: datasetVersionId,
      usage_type: 'test',
    });

    component.save();

    expect(component.usagesError()).toContain('solo puede aparecer una vez');
  });

  it('should register a version with the correct payload', () => {
    loadInitialData();
    fillRequired();

    component.save();

    const request = expectVersionRequest();

    expect(request.request.method).toBe('POST');

    expect(request.request.body).toEqual({
      version_label: 'revision-diciembre',
      artifact_uri: artifactUri,
      checksum: 'a'.repeat(64),
      dataset_usages: [
        {
          dataset_version_id: datasetVersionId,
          usage_type: 'training',
        },
      ],
    });

    request.flush({ id: 'new-version-uuid' }, { status: 201, statusText: 'Created' });

    expect(component.saving()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/models', modelId]);
  });

  it('should prevent simultaneous submissions', () => {
    loadInitialData();
    fillRequired();

    component.save();
    component.save();

    const requests = http.match(`/api/v1/models/${modelId}/versions/`);

    expect(requests.length).toBe(1);
    requests[0].flush({ id: 'new-version-uuid' });
  });

  it('should send the selected status UUID, algorithm and exact dataset version UUID', () => {
    loadInitialData();
    fillRequired();
    fixture.detectChanges();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#status_id');
    expect(select.options[1].text).toBe('En revisión');
    select.value = statusId;
    select.dispatchEvent(new Event('change'));
    component.form.controls.algorithm.setValue('  Regresión logística  ');
    component.form.controls.checksum.setValue('');

    component.save();

    const request = expectVersionRequest();
    expect(request.request.body).toEqual({
      version_label: 'revision-diciembre',
      artifact_uri: artifactUri,
      algorithm: 'Regresión logística',
      status_id: statusId,
      dataset_usages: [{ dataset_version_id: datasetVersionId, usage_type: 'training' }],
    });
    request.flush({ id: 'new-version-uuid' });
  });

  it('should reject an algorithm over 160 characters', () => {
    loadInitialData();
    fillRequired();
    component.form.controls.algorithm.setValue('a'.repeat(161));
    component.save();

    expect(component.errorFor('algorithm')).toContain('160');
    http.expectNone(`/api/v1/models/${modelId}/versions/`);
  });

  it('should handle duplicate version conflicts', () => {
    loadInitialData();
    fillRequired();

    component.save();

    expectVersionRequest().flush(
      { detail: 'La etiqueta de versión ya está registrada en este modelo.' },
      { status: 409, statusText: 'Conflict' },
    );

    expect(component.errorFor('version_label')).toContain('ya está registrada');

    expect(component.saving()).toBe(false);
    expect(component.form.controls.version_label.value).toBe('revision-diciembre');
  });

  it('should display nested validation errors', () => {
    loadInitialData();
    fillRequired();

    component.save();

    expectVersionRequest().flush(
      {
        detail: 'Error de validación.',
        errors: [
          {
            field: '/dataset_usages/0/dataset_version_id',
            message: 'La versión indicada no existe.',
          },
        ],
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(component.usageError(0, 'dataset_version_id')).toBe('La versión indicada no existe.');
  });

  it('should display checksum API errors beside the field', () => {
    loadInitialData();
    fillRequired();

    component.save();

    expectVersionRequest().flush(
      {
        detail: 'Error de validación.',
        errors: [
          { field: '/checksum', message: 'Checksum inválido.' },
          { field: '/artifact_uri', message: 'Referencia inválida.' },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(component.errorFor('checksum')).toBe('Checksum inválido.');
    expect(component.errorFor('artifact_uri')).toBe('Referencia inválida.');
  });

  it('should handle permission errors', () => {
    loadInitialData();
    fillRequired();

    component.save();

    expectVersionRequest().flush({}, { status: 403, statusText: 'Forbidden' });

    expect(component.submitError()).toContain('no tiene permiso');
  });

  it('should display datasets without versions', () => {
    loadInitialData();

    const usage = component.usages.at(0);

    usage.controls.dataset_id.setValue(42);
    component.onDatasetChange(usage);

    http
      .expectOne((request) => request.url === '/api/v1/datasets/42/versions/')
      .flush({
        items: [],
        next_cursor: null,
      });

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Este dataset no tiene versiones registradas.',
    );
  });

  it('should load additional dataset pages', () => {
    http.expectOne(`/api/v1/models/${modelId}/`).flush(model);

    http
      .expectOne(
        (request) => request.url === '/api/v1/datasets/' && request.params.get('page') === '1',
      )
      .flush({
        count: 2,
        next: '/api/v1/datasets/?page=2',
        previous: null,
        results: [dataset],
      });

    component.loadMoreDatasets();

    http
      .expectOne(
        (request) => request.url === '/api/v1/datasets/' && request.params.get('page') === '2',
      )
      .flush({
        count: 2,
        next: null,
        previous: '/api/v1/datasets/?page=1',
        results: [{ ...dataset, id: 43 }],
      });

    expect(component.datasets().length).toBe(2);
    expect(component.nextDatasetPage()).toBeNull();
  });

  it('should load additional dataset version pages', () => {
    loadInitialData();

    const usage = component.usages.at(0);

    usage.controls.dataset_id.setValue(42);
    component.onDatasetChange(usage);

    http
      .expectOne((request) => request.url === '/api/v1/datasets/42/versions/')
      .flush({
        items: [datasetVersion],
        next_cursor: 'next-cursor',
      });

    component.loadMoreVersions(usage);

    http
      .expectOne(
        (request) =>
          request.url === '/api/v1/datasets/42/versions/' &&
          request.params.get('cursor') === 'next-cursor',
      )
      .flush({
        items: [
          {
            ...datasetVersion,
            id: 'second-version-uuid',
            version_number: 2,
          },
        ],
        next_cursor: null,
      });

    expect(component.usageState(usage)?.versions.length).toBe(2);
  });

  it('should handle a model that does not exist', () => {
    http
      .expectOne(`/api/v1/models/${modelId}/`)
      .flush({}, { status: 404, statusText: 'Not Found' });

    http
      .expectOne((request) => request.url === '/api/v1/datasets/')
      .flush({
        count: 0,
        next: null,
        previous: null,
        results: [],
      });

    expect(component.loadState()).toBe('not-found');
  });

  it('should lock the version form until a failed registration completes', () => {
    loadInitialData();
    fillRequired();

    component.save();
    fixture.detectChanges();

    expect(component.form.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('#artifact_uri').disabled).toBe(true);

    component.addUsage();
    component.removeUsage(0);
    expect(component.usages.length).toBe(1);

    expectVersionRequest().flush({}, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(component.form.enabled).toBe(true);
    expect(component.saving()).toBe(false);
    expect(component.form.controls.artifact_uri.value).toBe(artifactUri);
    expect(component.submitError()).toContain('No se pudo registrar la versión');
  });

  it('should ignore a stale response after switching datasets', () => {
    loadInitialData();
    const usage = component.usages.at(0);

    usage.controls.dataset_id.setValue(42);
    component.onDatasetChange(usage);
    const previous = http.expectOne((request) => request.url === '/api/v1/datasets/42/versions/');

    usage.controls.dataset_id.setValue(43);
    component.onDatasetChange(usage);
    const currentVersion = { ...datasetVersion, dataset_id: 43, id: 'current-version' };
    http
      .expectOne((request) => request.url === '/api/v1/datasets/43/versions/')
      .flush({ items: [currentVersion], next_cursor: null });

    previous.flush({ items: [datasetVersion], next_cursor: null });

    expect(component.usageState(usage)?.versions).toEqual([currentVersion]);
    expect(usage.controls.dataset_version_id.value).toBe('');
  });

  it('should retry loading dataset versions after an error', () => {
    loadInitialData();
    const usage = component.usages.at(0);

    usage.controls.dataset_id.setValue(42);
    component.onDatasetChange(usage);
    http
      .expectOne((request) => request.url === '/api/v1/datasets/42/versions/')
      .flush({}, { status: 500, statusText: 'Server Error' });

    expect(component.usageState(usage)?.error).toContain('No se pudieron cargar');

    component.loadDatasetVersions(usage);
    http
      .expectOne((request) => request.url === '/api/v1/datasets/42/versions/')
      .flush({ items: [datasetVersion], next_cursor: null });

    expect(component.usageState(usage)?.error).toBe('');
    expect(component.usageState(usage)?.versions).toEqual([datasetVersion]);
  });

  it('should retry loading the dataset catalog after an error', () => {
    http.expectOne(`/api/v1/models/${modelId}/`).flush(model);
    http
      .expectOne((request) => request.url === '/api/v1/datasets/')
      .flush({}, { status: 500, statusText: 'Server Error' });

    expect(component.datasetsError()).toContain('No se pudo cargar');
    component.loadDatasets();
    http
      .expectOne((request) => request.url === '/api/v1/datasets/')
      .flush({ count: 1, next: null, previous: null, results: [dataset] });

    expect(component.datasetsError()).toBe('');
    expect(component.datasets()).toEqual([dataset]);
  });
});
