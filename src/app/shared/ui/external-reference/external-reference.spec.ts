import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ExternalReference } from './external-reference';

describe('ExternalReference', () => {
  let fixture: ComponentFixture<ExternalReference>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExternalReference],
    }).compileComponents();

    fixture = TestBed.createComponent(ExternalReference);
  });

  it('should keep S3 text accessible when copying fails', async () => {
    fixture.componentRef.setInput('reference', 's3://bucket/prefix/');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('blocked')) },
    });
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('code').textContent).toBe('s3://bucket/prefix/');
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain(
      'Puedes seleccionar el texto.',
    );
  });
});
