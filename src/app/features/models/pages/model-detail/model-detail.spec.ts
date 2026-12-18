import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';

import { MlModel, ModelVersionPage } from '../../models/ml-model';
import { ModelDetail } from './model-detail';
import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionRequirement, userAllows } from '../../../../core/auth/permissions';

const MODEL_ID = '6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f';
const MODEL_URL = `/api/v1/models/${MODEL_ID}/`;
const VERSIONS_URL = `/api/v1/models/${MODEL_ID}/versions/`;
const USERS_URL = '/api/v1/users/';

describe('ModelDetail', () => {
  let fixture: ComponentFixture<ModelDetail>;
  let http: HttpTestingController;

  const model: MlModel = {
    id: MODEL_ID,
    slug: 'aquavoice',
    name: 'AquaVoice',
    type: 'classification',
    type_name: 'Computacional',
    description: 'Clasifica cantos de aves.',
    owner_id: 3,
    created_at: '2026-11-20T15:30:00.000Z',
  };

  const versionPage = (cursor: string | null, numbers: number[]): ModelVersionPage => ({
    items: numbers.map((number) => ({
      id: `version-${number}`,
      model_id: MODEL_ID,
      version_number: number,
      version_label: `2.${number}.0`,
      algorithm: 'ResNet-50',
      status: 'approved',
      metrics: { accuracy: 0.943, f1: 0.933 },
      parameters: { epochs: 30 },
      artifact_uri: `s3://biogestor-artefactos/models/aquavoice/v${number}/model.bin`,
      checksum: 'a'.repeat(64),
      dataset_usages: [
        {
          dataset_version_id: 'dv-1',
          dataset_version_number: 1,
          dataset_version_label: 'corte-junio',
          dataset: { id: 42, name: 'Grabaciones' },
          usage_type: 'training',
        },
        {
          dataset_version_id: 'dv-2',
          dataset_version_number: 2,
          dataset_version_label: 'v2.0.1',
          dataset: { id: 42, name: 'Grabaciones' },
          usage_type: 'training',
        },
        { dataset_version_id: 'dv-3', dataset_version_number: 3, usage_type: 'test' },
      ],
      created_by_id: 1,
      created_at: '2026-11-21T10:00:00.000Z',
    })),
    next_cursor: cursor,
  });

  const VIEWER = ['models.view', 'model_versions.view', 'datasets.view'];
  const MODEL_MANAGEMENT = [
    ...VIEWER,
    'dataset_versions.view',
    'models.update',
    'models.delete',
    'model_versions.create',
    'model_versions.delete',
  ];
  const granted = signal<string[]>([]);

  beforeEach(async () => {
    granted.set(VIEWER);

    await TestBed.configureTestingModule({
      imports: [ModelDetail],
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

    fixture = TestBed.createComponent(ModelDetail);
    fixture.componentRef.setInput('id', MODEL_ID);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/catalogs/model_status/?include_inactive=true').flush({
      items: [
        { id: 'obsolete-id', name: 'Obsoleto', is_active: false },
        { id: 'evaluation-id', name: 'En evaluación', is_active: true },
      ],
    });
  });

  afterEach(() => {
    http.verify();
  });

  function text(): string {
    return fixture.nativeElement.textContent;
  }

  function respondModel(body: MlModel = model): void {
    http.expectOne(MODEL_URL).flush(body);
    if (body.owner_id) {
      http.expectOne(USERS_URL).flush([{ id: 3, name: 'Dra. Ana Lima' }]);
    }
    fixture.detectChanges();
  }

  function respondVersions(page: ModelVersionPage): void {
    http.expectOne((req) => req.url === VERSIONS_URL).flush(page);
    fixture.detectChanges();
  }

  it('protects linked versions and shows a conflict if a link appears before deletion', () => {
    granted.set(MODEL_MANAGEMENT);
    const page = versionPage(null, [1, 2]);
    page.items[0].dataset_usages = [];
    respondModel();
    respondVersions(page);

    const root = fixture.nativeElement as HTMLElement;
    const actions = root.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Eliminar versión"]',
    );
    expect(actions).toHaveLength(1);
    expect(text()).toContain('Con vínculos');
    actions[0].click();
    fixture.detectChanges();
    const dialog = root.querySelector('[role="alertdialog"]')!;
    expect(dialog.textContent).toContain('2.1.0');
    dialog.querySelector<HTMLButtonElement>('.btn-confirm')!.click();
    const request = http.expectOne(`${VERSIONS_URL}version-1/`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    expect(dialog.textContent).toContain('La versión tiene vínculos registrados.');
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('should hide the loaded history and open dialogs when the permissions are revoked', () => {
    granted.set(MODEL_MANAGEMENT);
    const page = versionPage(null, [1, 2]);
    page.items[0].dataset_usages = [];
    respondModel();
    respondVersions(page);

    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar versión"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="alertdialog"]')).not.toBeNull();

    granted.set(['models.view']);
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    expect(root.querySelector('table')).toBeNull();
    expect(text()).not.toContain('2.1.0');
  });

  it('should close the version dialog when only the history permission is revoked', () => {
    granted.set(MODEL_MANAGEMENT);
    const page = versionPage(null, [1, 2]);
    page.items[0].dataset_usages = [];
    respondModel();
    respondVersions(page);

    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar versión"]')!.click();
    fixture.detectChanges();

    granted.set(MODEL_MANAGEMENT.filter((code) => code !== 'model_versions.view'));
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    expect(text()).not.toContain('2.1.0');
    fixture.componentInstance.confirmDeleteVersion();
    http.expectNone(`${VERSIONS_URL}version-1/`);
  });

  it('should close the model deletion dialog when the permission is revoked', () => {
    granted.set(MODEL_MANAGEMENT);
    respondModel();
    respondVersions(versionPage(null, []));

    button('Eliminar modelo')!.click();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="alertdialog"]')).not.toBeNull();

    granted.set(VIEWER);
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    fixture.componentInstance.confirmDeleteModel();
    http.expectNone(MODEL_URL);
  });

  it('should display catalog type and subtype without the category', () => {
    respondModel({
      ...model,
      type: null,
      type_id: 'neural-id',
      type_name: 'Neuronal',
      subtype_id: 'transformer-id',
      subtype_name: 'Transformer',
    });
    http.expectOne('/api/v1/catalogs/model_type/?include_inactive=true').flush({
      items: [{ id: 'neural-id', name: 'Neuronal' }],
    });
    http.expectNone('/api/v1/catalogs/model_subtype/?include_inactive=true');
    respondVersions(versionPage(null, []));

    expect(text()).toContain('Neuronal');
    expect(text()).toContain('Transformer');
    expect(text()).not.toContain('Categoría');
  });

  function failVersions(status: number): void {
    http.expectOne((req) => req.url === VERSIONS_URL).flush(null, { status, statusText: 'Error' });
    fixture.detectChanges();
  }

  function button(label: string): HTMLButtonElement | undefined {
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    );
    return buttons.find((item) => item.textContent?.trim() === label);
  }

  function link(label: string): HTMLAnchorElement | undefined {
    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('a'));
    return links.find((item) => item.textContent?.trim() === label);
  }

  it('should show a loading message while the model is requested', () => {
    expect(text()).toContain('Cargando modelo...');

    respondModel();
    respondVersions(versionPage(null, []));
  });

  it('should render the model information and its owner', () => {
    respondModel();
    respondVersions(versionPage(null, []));

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('AquaVoice');
    expect(text()).toContain('Dra. Ana Lima');
    expect(text()).toContain('20/11/2026');
    expect(text()).toContain('aquavoice');
    expect(text()).toContain('Clasificación');
    expect(text()).toContain('Computacional');
    expect(text()).toContain('Clasifica cantos de aves.');
  });

  it('should hide management links without permission', () => {
    respondModel();
    respondVersions(versionPage(null, []));

    expect(link('Editar modelo')).toBeUndefined();
    expect(button('Eliminar modelo')).toBeUndefined();
    expect(link('+ Nueva versión')).toBeUndefined();
  });

  it('should show management links with permission', () => {
    granted.set(MODEL_MANAGEMENT);
    fixture.detectChanges();
    respondModel();
    respondVersions(versionPage(null, []));

    expect(link('Editar modelo')?.getAttribute('href')).toBe(`/models/${MODEL_ID}/edit`);
    expect(link('+ Nueva versión')?.getAttribute('href')).toBe(`/models/${MODEL_ID}/versions/new`);
  });

  it('should show only the actions granted to the profile', () => {
    granted.set([...VIEWER, 'dataset_versions.view', 'model_versions.create']);
    fixture.detectChanges();
    respondModel();
    respondVersions(versionPage(null, []));

    expect(link('+ Nueva versión')).toBeDefined();
    expect(link('Editar modelo')).toBeUndefined();
    expect(button('Eliminar modelo')).toBeUndefined();
    expect(fixture.nativeElement.textContent).not.toContain('Acciones');
  });

  it('should link to the metrics only with permission to view metric definitions', () => {
    respondModel();
    respondVersions(versionPage(null, []));

    expect(link('Métricas')).toBeUndefined();

    granted.set([...VIEWER, 'metric_definitions.view']);
    fixture.detectChanges();

    expect(link('Métricas')?.getAttribute('href')).toBe(`/models/${MODEL_ID}/metrics`);
  });

  it('should not request the history without permission to view versions', () => {
    granted.set(['models.view', 'datasets.view']);
    respondModel();

    http.expectNone((req) => req.url === VERSIONS_URL);
    expect(text()).toContain('Tu perfil no permite consultar el historial de versiones.');
    expect(button('Reintentar')).toBeUndefined();
    expect(fixture.nativeElement.querySelector('.status-filter')).toBeNull();
  });

  it('should show the datasets as text without permission to open them', () => {
    granted.set(['models.view', 'model_versions.view']);
    respondModel();
    respondVersions(versionPage(null, [1]));

    expect(text()).toContain('Grabaciones');
    expect(fixture.nativeElement.querySelector('.dataset-usages a')).toBeNull();
  });

  it('should confirm deletion and return to the model catalog after success', () => {
    granted.set(MODEL_MANAGEMENT);
    respondModel();
    respondVersions(versionPage(null, []));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    button('Eliminar modelo')!.click();
    fixture.detectChanges();
    button('Eliminar')!.click();
    const request = http.expectOne(MODEL_URL);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(navigate).toHaveBeenCalledWith(['/models']);
  });

  it('should explain why a model with versions cannot be deleted', () => {
    granted.set(MODEL_MANAGEMENT);
    respondModel();
    respondVersions(versionPage(null, [1]));
    button('Eliminar modelo')!.click();
    fixture.detectChanges();
    button('Eliminar')!.click();
    http.expectOne(MODEL_URL).flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(text()).toContain('El modelo tiene versiones registradas y no se puede eliminar.');
  });

  it('should show placeholders for the omitted optional fields', () => {
    respondModel({
      id: MODEL_ID,
      slug: 'aquavoice',
      name: 'AquaVoice',
      type: 'tracking',
      created_at: '2026-11-20T15:30:00.000Z',
    });
    respondVersions(versionPage(null, []));

    expect(text()).toContain('Seguimiento');
    expect(text()).toContain('Responsable: —');
    expect(text()).toContain('todavía no tiene versiones registradas');
  });

  it('should list the versions and load more with the cursor', () => {
    respondModel();
    respondVersions(versionPage('next-page', [3, 2]));

    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
    expect(text()).toContain('2.3.0');
    expect(fixture.nativeElement.querySelector('tbody tr .version-chip').textContent?.trim()).toBe(
      '2.3.0',
    );
    expect(text()).toContain('ResNet-50');
    expect(text()).toContain('Aprobado');
    expect(text()).toContain('accuracy: 0.943 · f1: 0.933');
    expect(text()).not.toContain('94.3%');
    const usageRows = Array.from(
      fixture.nativeElement.querySelectorAll('tbody tr:first-child .dataset-usages li'),
    ) as HTMLLIElement[];
    expect(
      usageRows.map((usage) => usage.querySelector('.version-chip')?.textContent?.trim()),
    ).toEqual(['corte-junio', 'v2.0.1', 'v3']);
    expect(usageRows[0].querySelector('a')?.getAttribute('href')).toBe('/datasets/42');
    expect(usageRows[1].textContent).toContain('Entrenamiento');
    expect(usageRows[2].textContent).toContain('Prueba');
    const artifacts = fixture.nativeElement.querySelectorAll('tbody tr app-external-reference');
    expect(artifacts).toHaveLength(2);
    expect(artifacts[0].textContent).toContain(
      's3://biogestor-artefactos/models/aquavoice/v3/model.bin',
    );
    expect(artifacts[0].querySelector('button').textContent.trim()).toBe('Copiar');

    button('Cargar más')!.click();
    const request = http.expectOne((req) => req.url === VERSIONS_URL);
    expect(request.request.params.get('cursor')).toBe('next-page');
    request.flush(versionPage(null, [1]));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(3);
    expect(button('Cargar más')).toBeUndefined();
  });

  it('should show a dash when no numeric historical metrics were stored', () => {
    respondModel();
    const page = versionPage(null, [1, 2]);
    page.items[0].metrics = {};
    page.items[1].metrics = { accuracy: null, note: 'pendiente' };
    respondVersions(page);

    const rows = Array.from(
      fixture.nativeElement.querySelectorAll('tbody tr'),
    ) as HTMLTableRowElement[];
    expect(rows.map((row) => row.cells[4].textContent?.trim())).toEqual(['—', '—']);
  });

  it('should link HTTPS artifacts and keep S3 artifacts copyable', () => {
    respondModel();
    const page = versionPage(null, [1]);
    page.items[0].artifact_uri = 'https://huggingface.co/example/model';
    respondVersions(page);

    const artifact = fixture.nativeElement.querySelector('tbody tr app-external-reference')!;
    const link = artifact.querySelector('a') as HTMLAnchorElement;
    expect(link.href).toBe('https://huggingface.co/example/model');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('should fall back to the numeric label for an older response', () => {
    respondModel();
    const page = versionPage(null, [4]);
    page.items[0].version_label = undefined;
    respondVersions(page);

    expect(text()).toContain('v4');
  });

  it('should render a version without checksum and keep its label and artifact', () => {
    respondModel();
    const page = versionPage(null, [5]);
    page.items[0].checksum = null;
    respondVersions(page);

    const row = fixture.nativeElement.querySelector('tbody tr');
    expect(row.querySelector('.version-chip').textContent.trim()).toBe('2.5.0');
    expect(row.textContent).toContain('s3://biogestor-artefactos/models/aquavoice/v5/model.bin');
    expect(row.querySelector('app-external-reference button').textContent.trim()).toBe('Copiar');
  });

  it('should filter the versions by status and keep the filter when loading more', () => {
    respondModel();
    respondVersions(versionPage(null, [3, 2]));

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('.status-filter');
    select.value = 'obsolete-id';
    select.dispatchEvent(new Event('change'));

    const filtered = http.expectOne((req) => req.url === VERSIONS_URL);
    expect(filtered.request.params.get('status_id')).toBe('obsolete-id');
    expect(filtered.request.params.has('status')).toBe(false);
    expect(filtered.request.params.has('cursor')).toBe(false);
    filtered.flush(versionPage('next-page', [1]));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(1);

    button('Cargar más')!.click();
    const next = http.expectOne((req) => req.url === VERSIONS_URL);
    expect(next.request.params.get('status_id')).toBe('obsolete-id');
    expect(next.request.params.get('cursor')).toBe('next-page');
    next.flush(versionPage(null, []));
    fixture.detectChanges();
  });

  it('should explain when no version matches the selected status', () => {
    respondModel();
    respondVersions(versionPage(null, [1]));

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('.status-filter');
    select.value = 'evaluation-id';
    select.dispatchEvent(new Event('change'));
    respondVersions(versionPage(null, []));

    expect(text()).toContain('No hay versiones con el estado seleccionado.');
  });

  it('should display a catalog status and algorithm when the legacy status is null', () => {
    respondModel();
    const page = versionPage(null, [1]);
    page.items[0].status = null;
    page.items[0].status_id = 'evaluation-id';
    page.items[0].algorithm = 'Regresión logística';
    respondVersions(page);

    const row = fixture.nativeElement.querySelector('tbody tr');
    expect(row.textContent).toContain('En evaluación');
    expect(row.textContent).toContain('Regresión logística');
  });

  it('should explain that the history is not available while the endpoint is missing', () => {
    respondModel();
    failVersions(404);

    expect(text()).toContain('AquaVoice');
    expect(text()).toContain('El historial de versiones todavía no está disponible.');
  });

  it('should keep the model visible when the versions fail and allow a retry', () => {
    respondModel();
    failVersions(500);

    expect(text()).toContain('No se pudo cargar el historial de versiones.');

    button('Reintentar')!.click();
    respondVersions(versionPage(null, [1]));

    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('should show "No encontrado" when the API answers 404', () => {
    http.expectOne(MODEL_URL).flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(text()).toContain('No encontrado');
    expect(text()).toContain(MODEL_ID);
  });

  it('should show the permission message from the API on 403', () => {
    http
      .expectOne(MODEL_URL)
      .flush(
        { detail: 'El catálogo de modelos requiere un perfil de administrador activo.' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();

    expect(text()).toContain('requiere un perfil de administrador activo');
  });

  it('should show an error and retry loading the model', () => {
    http.expectOne(MODEL_URL).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(text()).toContain('No se pudo cargar el modelo.');

    button('Reintentar')!.click();
    respondModel();
    respondVersions(versionPage(null, []));

    expect(text()).toContain('AquaVoice');
  });
});
