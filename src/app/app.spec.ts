import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { App } from './app';
import { routes } from './app.routes';

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should redirect the root route to the dashboard', async () => {
    const harness = await RouterTestingHarness.create('/');
    const router = TestBed.inject(Router);

    expect(router.url).toBe('/dashboard');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Panel principal',
    );

    expect(harness.routeNativeElement?.querySelectorAll('app-stat-card').length).toBe(4);
  });

  it('should navigate to the Datasets catalog', async () => {
    const harness = await RouterTestingHarness.create('/datasets');

    expect(harness.routeNativeElement?.querySelector('app-dataset-list')).not.toBeNull();

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Datasets');
  });

  it('should navigate to the Models catalog and a model detail', async () => {
    const harness = await RouterTestingHarness.create('/models');

    expect(harness.routeNativeElement?.querySelector('app-model-list')).not.toBeNull();

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Catálogo de modelos',
    );

    await harness.navigateByUrl('/models/6f1c2a4e-8b1d-4c3a-9e2f-1a2b3c4d5e6f');

    expect(harness.routeNativeElement?.querySelector('app-model-detail')).not.toBeNull();
  });

  it('should navigate to the Experiments placeholder', async () => {
    const harness = await RouterTestingHarness.create('/experiments');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Experimentos');
  });

  it('should redirect the legacy integration route', async () => {
    const harness = await RouterTestingHarness.create('/integration');
    const router = TestBed.inject(Router);

    expect(router.url).toBe('/integrations');

    expect(harness.routeNativeElement?.querySelector('app-integration')).not.toBeNull();
  });
});
