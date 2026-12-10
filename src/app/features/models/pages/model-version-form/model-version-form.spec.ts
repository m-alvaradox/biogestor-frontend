import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModelVersionForm } from './model-version-form';

describe('ModelVersionForm', () => {
  let component: ModelVersionForm;
  let fixture: ComponentFixture<ModelVersionForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModelVersionForm],
    }).compileComponents();

    fixture = TestBed.createComponent(ModelVersionForm);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
