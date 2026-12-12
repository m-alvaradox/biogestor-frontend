import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { DatasetVersionForm } from './dataset-version-form';

describe('DatasetVersionForm', () => {
  const canRegisterDatasetVersions = signal(true);
  const versionsUrl = '/api/v1/datasets/42/versions/';
  let fixture: ComponentFixture<DatasetVersionForm>;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    canRegisterDatasetVersions.set(true);
    await TestBed.configureTestingModule({
      imports: [DatasetVersionForm],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { canRegisterDatasetVersions } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DatasetVersionForm);
    fixture.componentRef.setInput('id', '42');
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => http.verify());

  function load(): void {
    fixture.detectChanges();
    http.expectOne('/api/v1/datasets/42/').flush({ id: 42, name: 'Grabaciones' });
    fixture.detectChanges();
  }

  it('registers a textual version without sending a checksum or numeric version', () => {
    load();
    const component = fixture.componentInstance;
    component.form.setValue({
      version_label: '  revisión de diciembre  ',
      storage_uri: 'https://example.org/datasets/42',
      checksum: '',
    });
    component.save();
    component.save();

    const request = http.expectOne(versionsUrl);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      version_label: 'revisión de diciembre',
      storage_uri: 'https://example.org/datasets/42',
    });
    request.flush({ version_label: 'revisión de diciembre' });
    expect(router.navigate).toHaveBeenCalledWith(['/datasets', 42], {
      state: { createdDatasetVersion: 'revisión de diciembre' },
    });
  });

  it('shows all field errors and allows another attempt with the same values', () => {
    load();
    const component = fixture.componentInstance;
    component.form.setValue({
      version_label: 'revision',
      storage_uri: 's3://biogestor-seed/datasets/42/',
      checksum: 'a'.repeat(64),
    });
    component.save();
    const request = http.expectOne(versionsUrl);
    expect(request.request.body.checksum).toBe('a'.repeat(64));
    request.flush(
      {
        detail: 'Revisa los campos.',
        errors: [
          { field: '/storage_uri', message: 'Bucket no autorizado.' },
          { field: '/checksum', message: 'Checksum inválido.' },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Bucket no autorizado.');
    expect(fixture.nativeElement.textContent).toContain('Checksum inválido.');
    expect(component.form.enabled).toBe(true);
    expect(component.form.controls.version_label.value).toBe('revision');

    component.save();
    http
      .expectOne(versionsUrl)
      .flush({ detail: 'La etiqueta ya existe.' }, { status: 409, statusText: 'Conflict' });
    expect(component.errorFor('version_label')).toBe('La etiqueta ya existe.');
  });

  it('does not offer version registration without permission', () => {
    canRegisterDatasetVersions.set(false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('no tiene permiso');
    http.expectNone('/api/v1/datasets/42/');
  });
});
