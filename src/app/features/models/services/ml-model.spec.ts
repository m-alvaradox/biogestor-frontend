import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { MlModel, MlModelPage, ModelVersionPage } from '../models/ml-model';
import { MlModelService, loadErrorMessage } from './ml-model';

const MODEL_ID = '6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f';

describe('MlModelService', () => {
  let service: MlModelService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(MlModelService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('requests the first page of the model catalog', () => {
    const page: MlModelPage = {
      items: [
        {
          id: MODEL_ID,
          slug: 'aquavoice',
          name: 'AquaVoice',
          type: 'classification',
          owner_id: 3,
          created_at: '2026-11-20T15:30:00.000Z',
        },
      ],
      next_cursor: null,
    };
    let response: MlModelPage | undefined;

    service.list().subscribe((result) => (response = result));

    const request = http.expectOne((req) => req.url === '/api/v1/models/');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush(page);

    expect(response).toEqual(page);
  });

  it('sends the cursor when loading the next catalog page', () => {
    service.list('abc123').subscribe();

    const request = http.expectOne((req) => req.url === '/api/v1/models/');
    expect(request.request.params.get('cursor')).toBe('abc123');
    request.flush({ items: [], next_cursor: null });
  });

  it('requests a single model by id', () => {
    const model: MlModel = {
      id: MODEL_ID,
      slug: 'aquavoice',
      name: 'AquaVoice',
      type: 'classification',
      created_at: '2026-11-20T15:30:00.000Z',
    };
    let response: MlModel | undefined;

    service.get(MODEL_ID).subscribe((result) => (response = result));

    const request = http.expectOne(`/api/v1/models/${MODEL_ID}/`);
    expect(request.request.method).toBe('GET');
    request.flush(model);

    expect(response).toEqual(model);
  });

  it('requests the versions of a model with cursor pagination', () => {
    const page: ModelVersionPage = { items: [], next_cursor: null };
    let response: ModelVersionPage | undefined;

    service
      .listVersions(MODEL_ID, { status: 'approved', cursor: 'next' })
      .subscribe((result) => (response = result));

    const request = http.expectOne((req) => req.url === `/api/v1/models/${MODEL_ID}/versions/`);
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.get('cursor')).toBe('next');
    expect(request.request.params.get('status')).toBe('approved');
    request.flush(page);

    expect(response).toEqual(page);
  });

  it('omits the status filter when it is not given', () => {
    service.listVersions(MODEL_ID).subscribe();

    const request = http.expectOne((req) => req.url === `/api/v1/models/${MODEL_ID}/versions/`);
    expect(request.request.params.has('status')).toBe(false);
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush({ items: [], next_cursor: null });
  });

  it('uses the API detail for a 403 and the fallback otherwise', () => {
    const forbidden = new HttpErrorResponse({
      status: 403,
      error: { detail: 'Se requiere un perfil de administrador activo.' },
    });
    const forbiddenWithoutDetail = new HttpErrorResponse({ status: 403, error: null });
    const serverError = new HttpErrorResponse({ status: 500 });

    expect(loadErrorMessage(forbidden, 'Fallo')).toBe(
      'Se requiere un perfil de administrador activo.',
    );
    expect(loadErrorMessage(forbiddenWithoutDetail, 'Fallo')).toContain('no tiene permiso');
    expect(loadErrorMessage(serverError, 'Fallo')).toBe('Fallo');
  });

  it('should create a model', () => {
    const payload = {
      slug: 'aquavoice',
      name: 'AquaVoice',
      type_id: 'neural-id',
    };

    const response = {
      ...payload,
      type: null,
      id: 'model-uuid',
      created_at: '2026-12-10T00:00:00Z',
    };

    service.create(payload).subscribe((model) => {
      expect(model).toEqual(response);
    });

    const req = http.expectOne('/api/v1/models/');

    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);

    req.flush(response, {
      status: 201,
      statusText: 'Created',
    });
  });

  it('should update an existing model', () => {
    const id = 'model-uuid';
    const payload = {
      name: 'AquaVoice Updated',
    };

    const response = {
      id,
      slug: 'aquavoice',
      name: payload.name,
      type: 'classification',
      created_at: '2026-12-10T00:00:00Z',
    };

    service.update(id, payload).subscribe((model) => {
      expect(model.name).toBe(payload.name);
    });

    const req = http.expectOne(`/api/v1/models/${id}/`);

    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual(payload);

    req.flush(response);
  });

  it('should create a model version', () => {
    const modelId = 'model-uuid';

    const payload = {
      version_label: 'revision-diciembre',
      artifact_uri: 's3://biogestor-seed/models/aquavoice/v1/model.bin',
      checksum: 'a'.repeat(64),
      dataset_usages: [
        {
          dataset_version_id: 'dataset-version-uuid',
          usage_type: 'training' as const,
        },
      ],
    };

    const response = {
      ...payload,
      id: 'version-uuid',
      model_id: modelId,
      version_number: 1,
      status: 'experimental',
      metrics: {},
      parameters: {},
      created_by_id: 1,
      created_at: '2026-12-10T00:00:00Z',
    };

    service.createVersion(modelId, payload).subscribe((version) => {
      expect(version.id).toBe(response.id);
      expect(version.version_number).toBe(1);
      expect(version.version_label).toBe('revision-diciembre');
      expect(version.dataset_usages).toEqual(payload.dataset_usages);
    });

    const req = http.expectOne(`/api/v1/models/${modelId}/versions/`);

    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);

    req.flush(response, {
      status: 201,
      statusText: 'Created',
    });
  });
});
