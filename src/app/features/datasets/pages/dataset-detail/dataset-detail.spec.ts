import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Navigation, Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionRequirement, userAllows } from '../../../../core/auth/permissions';
import { DatasetDetail, DatasetVersionPage, LinkedModelVersionPage } from '../../models/dataset';
import { DatasetDetailPage } from './dataset-detail';

describe('DatasetDetailPage', () => {
  let fixture: ComponentFixture<DatasetDetailPage>;
  let http: HttpTestingController;
  const granted = signal<string[]>([]);

  const audioDataset: DatasetDetail = {
    id: 5,
    name: 'Cantos de tilapia',
    type: 'audio',
    status: 'active',
    owner: { id: 3, name: 'Dra. Ana Lima' },
    created_at: '2026-10-20T15:30:00Z',
    description: 'Grabaciones nocturnas de tilapia.',
    metadata: {
      species: 'Tilapia',
      legacy_species: 'Valor histórico',
      sample_rate: 44100,
      enabled: false,
      tags: ['noche', 'lluvia'],
      settings: { depth: 2 },
      note: null,
    },
    species: 'Tilapia',
    farm: 'Granja Norte',
    pool: 'P-01',
    capture_date: '2026-10-01',
    type_metadata: { sample_rate: 44100, channels: 2 },
    storage: {
      s3_uri: 's3://biogestor/datasets/5/',
      file_format: '.WAV',
      size_bytes: 2.4 * 1024 ** 3,
      file_count: 12,
    },
  };

  const imageDataset: DatasetDetail = {
    id: 6,
    name: 'Fotos de camarón',
    type: 'image',
    status: 'archived',
    owner: null,
    created_at: '2026-10-18T10:00:00Z',
    description: null,
    metadata: {},
    species: null,
    farm: null,
    pool: null,
    capture_date: null,
    type_metadata: null,
    storage: { s3_uri: null, file_format: null, size_bytes: null, file_count: null },
  };

  beforeEach(async () => {
    granted.set([
      'datasets.view',
      'datasets.update',
      'datasets.delete',
      'dataset_versions.view',
      'model_versions.view',
      'models.view',
    ]);
    await TestBed.configureTestingModule({
      imports: [DatasetDetailPage],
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

    fixture = TestBed.createComponent(DatasetDetailPage);
    http = TestBed.inject(HttpTestingController);
  });

  const SECONDARY_URL = /^\/api\/v1\/(datasets\/\d+\/(versions|models)|users)\/$/;

  afterEach(() => {
    http.match((request) => SECONDARY_URL.test(request.url));
    http.verify();
  });

  function open(id: string): void {
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  function text(): string {
    return fixture.nativeElement.textContent;
  }

  function fields(section: number): string[][] {
    const card = fixture.nativeElement.querySelectorAll('.detail-card')[section];
    const terms = Array.from(card.querySelectorAll('dt')) as HTMLElement[];
    return terms.map((term) => [
      term.textContent?.trim() ?? '',
      (term.nextElementSibling as HTMLElement).textContent?.trim() ?? '',
    ]);
  }

  it('should show a loading message while the request is pending', () => {
    open('5');

    expect(text()).toContain('Cargando dataset...');

    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
  });

  it('should display the metadata of the requested dataset', () => {
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Cantos de tilapia');
    expect(text()).toContain('Audio');
    expect(text()).toContain('Activo');
    expect(text()).toContain('Investigador: Dra. Ana Lima');
    expect(text()).toContain('Registrado el 20/10/2026');
    expect(fixture.nativeElement.querySelector('.description-text').textContent.trim()).toBe(
      'Grabaciones nocturnas de tilapia.',
    );
    const metadataFields = fields(0);
    expect(metadataFields.slice(0, 5)).toEqual([
      ['species', 'Tilapia'],
      ['legacy_species', 'Valor histórico'],
      ['sample_rate', '44100'],
      ['enabled', 'false'],
      ['tags', metadataFields[4][1]],
    ]);
    expect(JSON.parse(metadataFields[4][1])).toEqual(['noche', 'lluvia']);
    expect(JSON.parse(metadataFields[5][1])).toEqual({ depth: 2 });
    expect(metadataFields[6]).toEqual(['note', 'null']);
    expect(fields(1)).toEqual([['Ubicación / referencia', 's3://biogestor/datasets/5/ Copiar']]);
    const reference = fixture.nativeElement.querySelector('[aria-labelledby="storage-title"] dd');
    expect(reference.querySelector('code').textContent.trim()).toBe('s3://biogestor/datasets/5/');
    expect(reference.querySelector('a')).toBeNull();
    expect(reference.querySelector('button').textContent.trim()).toBe('Copiar');
  });

  it('should link valid HTTPS references in a new tab', () => {
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush({
      ...audioDataset,
      storage_uri: 'https://drive.google.com/file/d/example',
    });
    fixture.detectChanges();

    const reference = fixture.nativeElement.querySelector(
      '[aria-labelledby="storage-title"] a',
    ) as HTMLAnchorElement;
    expect(reference.href).toBe('https://drive.google.com/file/d/example');
    expect(reference.target).toBe('_blank');
    expect(reference.rel).toBe('noopener noreferrer');
  });

  it('should show historical invalid references as selectable text', () => {
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush({
      ...audioDataset,
      storage_uri: 'javascript:alert(1)',
    });
    fixture.detectChanges();

    const reference = fixture.nativeElement.querySelector('[aria-labelledby="storage-title"] dd');
    expect(reference.querySelector('code').textContent.trim()).toBe('javascript:alert(1)');
    expect(reference.querySelector('a')).toBeNull();
    expect(reference.querySelector('button')).toBeNull();
  });

  it('should show the HTTPS normalization edge cases as text', () => {
    for (const reference of [
      'https:///example.org',
      'https://@example.org/x',
      'https://127.000.0.1/x',
      'https://%65xample.org/x',
    ]) {
      open('5');
      http.expectOne('/api/v1/datasets/5/').flush({
        ...audioDataset,
        storage_uri: reference,
      });
      fixture.detectChanges();

      const element = fixture.nativeElement.querySelector('[aria-labelledby="storage-title"] dd');
      expect(element.querySelector('code').textContent.trim()).toBe(reference);
      expect(element.querySelector('a')).toBeNull();
      fixture.destroy();
      fixture = TestBed.createComponent(DatasetDetailPage);
      fixture.componentRef.setInput('id', '5');
    }
  });

  it('should display a different dataset with empty values', () => {
    open('6');
    http.expectOne('/api/v1/datasets/6/').flush(imageDataset);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Fotos de camarón');
    expect(text()).toContain('Imagen');
    expect(text()).toContain('Archivado');
    expect(text()).toContain('Investigador: —');
    expect(fixture.nativeElement.querySelector('.description-text').textContent.trim()).toBe('—');
    expect(fields(0).map(([, value]) => value)).toEqual([]);
    expect(
      fixture.nativeElement.querySelector('[aria-labelledby="metadata-title"]').textContent,
    ).toContain('No hay metadatos personalizados.');
    expect(fields(1)).toEqual([['Ubicación / referencia', '—']]);
  });

  it('should show a dash for empty text values', () => {
    open('6');
    http.expectOne('/api/v1/datasets/6/').flush({
      ...imageDataset,
      species: '',
      farm: '',
      pool: '',
      type_metadata: {},
      metadata: {},
      storage: { s3_uri: '', file_format: '', size_bytes: null, file_count: 0 },
    });
    fixture.detectChanges();

    expect(fields(0).map(([, value]) => value)).toEqual([]);
    expect(fields(1)).toEqual([['Ubicación / referencia', '—']]);
  });

  it('should show "Sin estado" when the dataset has no status', () => {
    open('6');
    http.expectOne('/api/v1/datasets/6/').flush({ ...imageDataset, status: null });
    fixture.detectChanges();

    expect(text()).toContain('Sin estado');
  });

  it('should link the edit button to the edit form', () => {
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.header-actions a');

    expect(link.textContent?.trim()).toBe('Editar');
    expect(link.getAttribute('href')).toBe('/datasets/5/edit');
    expect(fixture.nativeElement.querySelector('.success-message')).toBeNull();
  });

  it('should hide dataset and version actions from a read-only profile', () => {
    granted.set(['datasets.view']);
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.header-actions a')).toBeNull();
    expect(fixture.nativeElement.querySelector('.header-actions .btn-danger')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Nueva versión');
  });

  it('should not request the histories that the profile cannot view', () => {
    granted.set(['datasets.view']);
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    http.expectNone('/api/v1/datasets/5/versions/');
    http.expectNone('/api/v1/datasets/5/models/');
    expect(text()).toContain('Tu perfil no permite consultar el historial de versiones.');
    expect(text()).toContain('Tu perfil no permite consultar los modelos vinculados.');
    expect(text()).not.toContain('Reintentar');
  });

  it('should show the new version link with permission', () => {
    granted.set(['datasets.view', 'dataset_versions.create']);
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    const link = Array.from(
      fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>,
    ).find((anchor) => anchor.textContent?.trim() === 'Nueva versión');

    expect(link?.getAttribute('href')).toBe('/datasets/5/versions/new');
  });

  it('should confirm the update when coming back from the edit form', () => {
    vi.spyOn(TestBed.inject(Router), 'currentNavigation').mockReturnValue({
      extras: { state: { updatedDataset: 'Cantos de tilapia v2' } },
    } as unknown as Navigation);
    fixture.destroy();
    fixture = TestBed.createComponent(DatasetDetailPage);
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.success-message').textContent).toContain(
      'Dataset "Cantos de tilapia v2" actualizado correctamente.',
    );
  });

  it('should confirm the registration when coming from the create form', () => {
    vi.spyOn(TestBed.inject(Router), 'currentNavigation').mockReturnValue({
      extras: { state: { createdDataset: 'Cantos de tilapia' } },
    } as unknown as Navigation);
    fixture.destroy();
    fixture = TestBed.createComponent(DatasetDetailPage);
    open('5');
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.success-message').textContent).toContain(
      'Dataset "Cantos de tilapia" registrado correctamente.',
    );
  });

  it('should show "No encontrado" when the API returns 404', () => {
    open('999999');
    http
      .expectOne('/api/v1/datasets/999999/')
      .flush({ detail: 'No encontrado.' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(text()).toContain('No encontrado');
    expect(text()).toContain('999999');
  });

  it('should show "No encontrado" without calling the API for an invalid id', () => {
    open('abc');

    http.expectNone(() => true);
    expect(text()).toContain('No encontrado');
  });

  it('should show an error and retry the request', () => {
    open('5');
    http
      .expectOne('/api/v1/datasets/5/')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();

    expect(text()).toContain('No se pudo cargar el dataset.');

    fixture.nativeElement.querySelector('.state-card button').click();
    http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    fixture.detectChanges();

    expect(text()).not.toContain('No se pudo cargar el dataset.');
    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Cantos de tilapia');
  });

  it('should link back to the catalog', () => {
    open('abc');

    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.back-link');

    expect(link.getAttribute('href')).toBe('/datasets');
  });

  describe('delete', () => {
    let router: Router;

    beforeEach(() => {
      router = TestBed.inject(Router);
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      open('5');
      http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
      fixture.detectChanges();
      fixture.nativeElement.querySelector('.header-actions .btn-danger').click();
      fixture.detectChanges();
    });

    function dialog(): HTMLElement | null {
      return fixture.nativeElement.querySelector('[role="alertdialog"]');
    }

    function dialogButton(label: string): HTMLButtonElement {
      const buttons = Array.from(
        fixture.nativeElement.querySelectorAll('.dialog-actions button'),
      ) as HTMLButtonElement[];
      return buttons.find((button) => button.textContent?.trim() === label)!;
    }

    it('should ask for confirmation before deleting', () => {
      expect(dialog()?.textContent).toContain(
        '¿Eliminar «Cantos de tilapia»? Esta acción no se puede deshacer.',
      );
      http.expectNone('/api/v1/datasets/5/');
    });

    it('should close the dialog without deleting when cancelled', () => {
      dialogButton('Cancelar').click();
      fixture.detectChanges();

      expect(dialog()).toBeNull();
      http.expectNone('/api/v1/datasets/5/');
    });

    it('should close the dialog without deleting when the permission is revoked', () => {
      granted.set(['datasets.view']);
      fixture.detectChanges();

      expect(dialog()).toBeNull();
      fixture.componentInstance.confirmDelete();
      http.expectNone('/api/v1/datasets/5/');
    });

    it('should delete the dataset and return to the catalog', () => {
      dialogButton('Eliminar').click();
      fixture.detectChanges();

      const request = http.expectOne('/api/v1/datasets/5/');
      expect(request.request.method).toBe('DELETE');
      expect(dialogButton('Eliminando...').disabled).toBe(true);

      request.flush(null, { status: 204, statusText: 'No Content' });

      expect(router.navigate).toHaveBeenCalledWith(['/datasets'], {
        state: { deletedDataset: 'Cantos de tilapia' },
      });
    });

    it('should stay on the detail and explain a 404 instead of assuming the deletion', () => {
      dialogButton('Eliminar').click();
      http
        .expectOne('/api/v1/datasets/5/')
        .flush({ detail: 'No encontrado.' }, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();

      expect(dialog()?.textContent).toContain(
        'El dataset no existe o la eliminación no está disponible.',
      );
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('should keep the dialog open and show the reason when the API refuses', () => {
      dialogButton('Eliminar').click();
      http
        .expectOne('/api/v1/datasets/5/')
        .flush(
          { detail: 'El dataset tiene experimentos asociados.' },
          { status: 409, statusText: 'Conflict' },
        );
      fixture.detectChanges();

      expect(dialog()?.textContent).toContain('El dataset tiene experimentos asociados.');
      expect(dialogButton('Eliminar').disabled).toBe(false);
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('should show a generic message when the server fails', () => {
      dialogButton('Eliminar').click();
      http
        .expectOne('/api/v1/datasets/5/')
        .flush(null, { status: 500, statusText: 'Internal Server Error' });
      fixture.detectChanges();

      expect(dialog()?.textContent).toContain('No se pudo eliminar el dataset.');
    });
  });

  describe('versions and linked models', () => {
    const versionsPage: DatasetVersionPage = {
      items: [
        {
          id: 'snapshot-2',
          dataset_id: 5,
          version_number: 2,
          version_label: 'revision-diciembre',
          storage_uri: 's3://biogestor-seed/datasets/5/v2/manifest.json',
          checksum: 'abcdef0123456789'.repeat(4),
          metadata: {},
          created_by_id: 3,
          created_at: '2026-12-09T14:05:00Z',
        },
      ],
      next_cursor: null,
    };

    const linkedPage: LinkedModelVersionPage = {
      items: [
        {
          id: 'model-version-1',
          version_number: 1,
          version_label: '1.0.0',
          status: 'approved',
          created_at: '2026-12-10T15:00:00Z',
          model: { id: 'model-1', name: 'AquaVoice' },
          dataset_usages: [
            { dataset_version_id: 'snapshot-1', dataset_version_number: 1, usage_type: 'training' },
            {
              dataset_version_id: 'snapshot-2',
              dataset_version_number: 2,
              dataset_version_label: 'dataset-v2',
              usage_type: 'test',
            },
          ],
        },
      ],
      next_cursor: null,
    };

    const empty = { items: [], next_cursor: null };

    function load(): void {
      open('5');
      http.expectOne('/api/v1/datasets/5/').flush(audioDataset);
    }

    function versionsRequest(cursor?: string) {
      return http.expectOne(
        (request) =>
          request.url === '/api/v1/datasets/5/versions/' &&
          request.params.get('cursor') === (cursor ?? null),
      );
    }

    function linkedRequest(cursor?: string) {
      return http.expectOne(
        (request) =>
          request.url === '/api/v1/datasets/5/models/' &&
          request.params.get('cursor') === (cursor ?? null),
      );
    }

    function usersRequest() {
      return http.expectOne('/api/v1/users/');
    }

    function card(title: string): HTMLElement {
      const cards = Array.from(
        fixture.nativeElement.querySelectorAll('.list-card'),
      ) as HTMLElement[];
      return cards.find((section) => section.querySelector('h2')?.textContent?.trim() === title)!;
    }

    function rows(title: string): string[][] {
      return (Array.from(card(title).querySelectorAll('tbody tr')) as HTMLElement[]).map((row) =>
        (Array.from(row.querySelectorAll('td')) as HTMLElement[]).map(
          (cell) => cell.textContent?.trim() ?? '',
        ),
      );
    }

    function button(title: string, label: string): HTMLButtonElement {
      const buttons = Array.from(card(title).querySelectorAll('button')) as HTMLButtonElement[];
      return buttons.find((item) => item.textContent?.trim() === label)!;
    }

    it('offers deletion only for an unlinked version and removes it after confirmation', () => {
      const version = { ...versionsPage.items[0], has_links: false };
      const linked = { ...version, id: 'linked', version_label: 'vinculada', has_links: true };
      load();
      versionsRequest().flush({ items: [version, linked], next_cursor: null });
      fixture.detectChanges();
      expect(card('Historial de versiones').querySelector('.btn-danger')).toBeNull();

      granted.update((codes) => [...codes, 'dataset_versions.delete']);
      fixture.detectChanges();
      expect(rows('Historial de versiones')[1].at(-1)).toBe('Con vínculos');
      button('Historial de versiones', 'Eliminar').click();
      fixture.detectChanges();
      const dialog = fixture.nativeElement.querySelector('[role="alertdialog"]');
      expect(dialog.textContent).toContain('revision-diciembre');
      dialog.querySelector('.btn-confirm').click();

      const request = http.expectOne('/api/v1/datasets/5/versions/snapshot-2/');
      expect(request.request.method).toBe('DELETE');
      request.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      expect(rows('Historial de versiones')).toHaveLength(1);
      expect(rows('Historial de versiones')[0][0]).toBe('vinculada');
      expect(text()).toContain('Versión «revision-diciembre» eliminada.');
    });

    it('shows migrated catalog labels, both historical snapshots and their exact linked usages', () => {
      open('5');
      http.expectOne('/api/v1/datasets/5/').flush({
        ...audioDataset,
        name: 'Grabaciones históricas',
        type_name: 'Audio',
        status_name: 'Procesando',
        metadata: {
          species: 'Etiqueta anterior',
          legacy_species: 'Tilapia',
          samples: [1, false, null],
        },
      });
      const first = {
        ...versionsPage.items[0],
        id: 'ab54e8e4-187a-4222-8222-e5bee2e3b5dc',
        version_number: 1,
        version_label: 'v1',
      };
      const second = {
        ...first,
        id: 'ab54e8e4-187a-4222-8222-e5bee2e3b5dd',
        version_number: 2,
        version_label: 'v2',
        checksum: '2'.repeat(64),
      };
      versionsRequest().flush({ items: [second, first], next_cursor: null });
      linkedRequest().flush({
        items: [
          {
            ...linkedPage.items[0],
            version_label: '2.1.0',
            dataset_usages: [
              {
                dataset_version_id: first.id,
                dataset_version_number: first.version_number,
                dataset_version_label: first.version_label,
                usage_type: 'training',
              },
              {
                dataset_version_id: second.id,
                dataset_version_number: second.version_number,
                dataset_version_label: second.version_label,
                usage_type: 'validation',
              },
            ],
          },
        ],
        next_cursor: null,
      });
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('Procesando');
      expect(fixture.nativeElement.textContent).toContain('Etiqueta anterior');
      expect(fixture.nativeElement.textContent).toContain('Tilapia');
      expect(rows('Historial de versiones').map((row) => row[0])).toEqual(['v2', 'v1']);
      expect(rows('Historial de versiones')[0][4]).toBe('222222222222…');
      expect(rows('Modelos vinculados')[0].slice(1, 4)).toEqual([
        '2.1.0',
        'Aprobado',
        'Entrenamiento (v1) · Validación (v2)',
      ]);
    });

    it('should show the version history with who registered each version', () => {
      load();
      versionsRequest().flush(versionsPage);
      linkedRequest().flush(empty);
      usersRequest().flush([{ id: 3, name: 'Dra. Ana Lima' }]);
      fixture.detectChanges();

      expect(rows('Historial de versiones')).toEqual([
        [
          'revision-diciembre',
          '09/12/2026 ' + new Date('2026-12-09T14:05:00Z').toTimeString().slice(0, 5),
          'Dra. Ana Lima',
          's3://biogestor-seed/datasets/5/v2/manifest.json Copiar',
          'abcdef012345…',
        ],
      ]);
      const checksum = card('Historial de versiones').querySelectorAll('td code')[1];
      expect(checksum.getAttribute('title')).toBe('abcdef0123456789'.repeat(4));
    });

    it('should link HTTPS version references and keep S3 references copyable', () => {
      load();
      versionsRequest().flush({
        ...versionsPage,
        items: [{ ...versionsPage.items[0], storage_uri: 'https://drive.google.com/file/d/v2' }],
      });
      linkedRequest().flush(empty);
      usersRequest().flush([]);
      fixture.detectChanges();

      const reference = card('Historial de versiones').querySelector('app-external-reference')!;
      const link = reference.querySelector('a') as HTMLAnchorElement;
      expect(link.href).toBe('https://drive.google.com/file/d/v2');
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener noreferrer');
    });

    it('should show a dash when the registrant cannot be resolved', () => {
      load();
      versionsRequest().flush(versionsPage);
      linkedRequest().flush(empty);
      usersRequest().flush('Error', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(rows('Historial de versiones')[0][2]).toBe('—');
    });

    it('should show a dash when a version has no checksum', () => {
      load();
      versionsRequest().flush({
        ...versionsPage,
        items: [{ ...versionsPage.items[0], checksum: null }],
      });
      linkedRequest().flush(empty);
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(rows('Historial de versiones')[0][4]).toBe('—');
      expect(rows('Historial de versiones')[0][0]).toBe('revision-diciembre');
      expect(rows('Historial de versiones')[0][3]).toContain(
        's3://biogestor-seed/datasets/5/v2/manifest.json',
      );
    });

    it('should explain when the dataset has no versions or linked models', () => {
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush(empty);
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(card('Historial de versiones').textContent).toContain(
        'Este dataset todavía no tiene versiones registradas.',
      );
      expect(card('Modelos vinculados').textContent).toContain(
        'Ningún modelo usa este dataset todavía.',
      );
      expect(card('Historial de versiones').querySelector('table')).toBeNull();
      expect(card('Modelos vinculados').querySelector('table')).toBeNull();
    });

    it('should show loading messages while both sections are pending', () => {
      load();
      fixture.detectChanges();

      expect(card('Historial de versiones').textContent).toContain('Cargando versiones...');
      expect(card('Modelos vinculados').textContent).toContain('Cargando modelos vinculados...');
    });

    it('should load more versions with the next cursor', () => {
      load();
      versionsRequest().flush({ ...versionsPage, next_cursor: 'cursor-2' });
      linkedRequest().flush(empty);
      usersRequest().flush([]);
      fixture.detectChanges();

      button('Historial de versiones', 'Cargar más').click();
      versionsRequest('cursor-2').flush({
        items: [
          {
            ...versionsPage.items[0],
            id: 'snapshot-1',
            version_number: 1,
            version_label: undefined,
          },
        ],
        next_cursor: null,
      });
      fixture.detectChanges();

      expect(rows('Historial de versiones').map((row) => row[0])).toEqual([
        'revision-diciembre',
        'v1',
      ]);
      expect(button('Historial de versiones', 'Cargar más')).toBeUndefined();
    });

    it('should show an error and retry the version history', () => {
      load();
      versionsRequest().flush('Error', { status: 500, statusText: 'Server Error' });
      linkedRequest().flush(empty);
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(card('Historial de versiones').textContent).toContain(
        'No se pudo cargar el historial de versiones.',
      );

      button('Historial de versiones', 'Reintentar').click();
      versionsRequest().flush(versionsPage);
      fixture.detectChanges();

      expect(rows('Historial de versiones')).toHaveLength(1);
    });

    it('should hide the loaded histories and open dialogs when the permissions are revoked', () => {
      granted.update((codes) => [...codes, 'dataset_versions.delete']);
      load();
      versionsRequest().flush({
        items: [{ ...versionsPage.items[0], has_links: false }],
        next_cursor: null,
      });
      linkedRequest().flush(linkedPage);
      usersRequest().flush([]);
      fixture.detectChanges();
      button('Historial de versiones', 'Eliminar').click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="alertdialog"]')).not.toBeNull();

      granted.set(['datasets.view']);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[role="alertdialog"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('tbody')).toBeNull();
      expect(text()).not.toContain('AquaVoice');
    });

    it('should close the version dialog when only the history permission is revoked', () => {
      granted.update((codes) => [...codes, 'dataset_versions.delete']);
      load();
      versionsRequest().flush({
        items: [{ ...versionsPage.items[0], has_links: false }],
        next_cursor: null,
      });
      fixture.detectChanges();
      button('Historial de versiones', 'Eliminar').click();
      fixture.detectChanges();

      granted.update((codes) => codes.filter((code) => code !== 'dataset_versions.view'));
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[role="alertdialog"]')).toBeNull();
      expect(text()).not.toContain('revision-diciembre');
      fixture.componentInstance.confirmDeleteVersion();
      http.expectNone('/api/v1/datasets/5/versions/snapshot-2/');
    });

    it('should list the linked models with their usage of the dataset', () => {
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush(linkedPage);
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(rows('Modelos vinculados')).toEqual([
        [
          'AquaVoice',
          '1.0.0',
          'Aprobado',
          'Entrenamiento (v1) · Prueba (dataset-v2)',
          '10/12/2026',
        ],
      ]);
    });

    it('should display the catalog status of a linked model version', () => {
      load();
      versionsRequest().flush(empty);
      usersRequest().flush([]);
      linkedRequest().flush({
        items: [{ ...linkedPage.items[0], status: null, status_id: 'review-id' }],
        next_cursor: null,
      });
      http.expectOne('/api/v1/catalogs/model_status/?include_inactive=true').flush({
        items: [{ id: 'review-id', name: 'En revisión' }],
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('En revisión');
    });

    it('should link each linked model to its detail page', () => {
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush(linkedPage);
      usersRequest().flush([]);
      fixture.detectChanges();

      const link = card('Modelos vinculados').querySelector('a.model-link');
      expect(link?.getAttribute('href')).toBe('/models/model-1');
    });

    it('should show each linked model as text without permission to open models', () => {
      granted.update((codes) => codes.filter((code) => code !== 'models.view'));
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush(linkedPage);
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(card('Modelos vinculados').querySelector('a.model-link')).toBeNull();
      expect(rows('Modelos vinculados')[0][0]).toBe(linkedPage.items[0].model.name);
    });

    it('should use the version number when a linked version has no label', () => {
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush({
        items: [{ ...linkedPage.items[0], version_label: null, version_number: 3 }],
        next_cursor: null,
      });
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(rows('Modelos vinculados')[0][1]).toBe('v3');
    });

    it('should load more linked models with the next cursor', () => {
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush({ ...linkedPage, next_cursor: 'cursor-2' });
      usersRequest().flush([]);
      fixture.detectChanges();

      button('Modelos vinculados', 'Cargar más').click();
      linkedRequest('cursor-2').flush({
        items: [
          {
            ...linkedPage.items[0],
            id: 'model-version-2',
            model: { id: 'model-2', name: 'ShrimpEye' },
          },
        ],
        next_cursor: null,
      });
      fixture.detectChanges();

      expect(rows('Modelos vinculados').map((row) => row[0])).toEqual(['AquaVoice', 'ShrimpEye']);
    });

    it('should say the linked models are not available yet when the API returns 404', () => {
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush('Not found', { status: 404, statusText: 'Not Found' });
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(card('Modelos vinculados').textContent).toContain(
        'Los modelos vinculados todavía no están disponibles.',
      );
      expect(button('Modelos vinculados', 'Reintentar')).toBeUndefined();
    });

    it('should show an error and retry the linked models', () => {
      load();
      versionsRequest().flush(empty);
      linkedRequest().flush('Error', { status: 500, statusText: 'Server Error' });
      usersRequest().flush([]);
      fixture.detectChanges();

      expect(card('Modelos vinculados').textContent).toContain(
        'No se pudieron cargar los modelos vinculados.',
      );

      button('Modelos vinculados', 'Reintentar').click();
      linkedRequest().flush(linkedPage);
      fixture.detectChanges();

      expect(rows('Modelos vinculados')).toHaveLength(1);
    });

    it('should keep the dataset visible when the extra sections fail', () => {
      load();
      versionsRequest().flush('Error', { status: 500, statusText: 'Server Error' });
      linkedRequest().flush('Error', { status: 500, statusText: 'Server Error' });
      usersRequest().flush('Error', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe(
        'Cantos de tilapia',
      );
      expect(fields(0)[0]).toEqual(['species', 'Tilapia']);
    });
  });
});
