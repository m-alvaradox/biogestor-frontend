import { Component, computed, input, signal } from '@angular/core';
import { classifyExternalReference } from '../../utils/external-reference';

@Component({
  selector: 'app-external-reference',
  templateUrl: './external-reference.html',
  styleUrl: './external-reference.scss',
})
export class ExternalReference {
  readonly reference = input.required<string>();

  readonly kind = computed(() => classifyExternalReference(this.reference()));
  readonly copyState = signal<'idle' | 'copied' | 'failed'>('idle');

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.reference());
      this.copyState.set('copied');
    } catch {
      this.copyState.set('failed');
    }
  }
}
