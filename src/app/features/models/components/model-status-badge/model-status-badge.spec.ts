import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModelStatusBadge } from './model-status-badge';

describe('ModelStatusBadge', () => {
  let fixture: ComponentFixture<ModelStatusBadge>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModelStatusBadge],
    }).compileComponents();

    fixture = TestBed.createComponent(ModelStatusBadge);
  });

  function render(status: string): HTMLElement {
    fixture.componentRef.setInput('status', status);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-badge');
  }

  it('should translate each RF-12 status and pick its tone', () => {
    const cases = [
      ['experimental', 'Experimental', 'badge-warning'],
      ['evaluation', 'En evaluación', 'badge-neutral'],
      ['approved', 'Aprobado', 'badge-success'],
      ['obsolete', 'Obsoleto', 'badge-muted'],
    ];

    for (const [status, label, tone] of cases) {
      const badge = render(status);

      expect(badge.textContent?.trim()).toBe(label);
      expect(badge.classList).toContain(tone);
    }
  });

  it('should show an unknown status as received', () => {
    const badge = render('archived');

    expect(badge.textContent?.trim()).toBe('archived');
    expect(badge.classList).toContain('badge-neutral');
  });
});
