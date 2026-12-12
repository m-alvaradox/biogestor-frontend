import { AbstractControl, ValidationErrors } from '@angular/forms';
import { classifyExternalReference } from './external-reference';

export const CHECKSUM_PATTERN = /^[a-f0-9]{64}$/;

export function validVersionReference(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;
  return value && classifyExternalReference(value) === 'invalid'
    ? { invalidReference: true }
    : null;
}

export function validVersionLabel(control: AbstractControl): ValidationErrors | null {
  const label = (control.value as string).trim();
  if (!label) {
    return { required: true };
  }
  if (label.length > 100) {
    return { maxlength: { requiredLength: 100, actualLength: label.length } };
  }
  return label.includes('\0') ? { invalidLabel: true } : null;
}
