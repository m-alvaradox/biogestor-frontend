import { Component, computed, input } from '@angular/core';
import { Badge, BadgeTone } from '../../../../shared/ui/badge/badge';
import { ModelVersionStatus } from '../../models/ml-model';
import { ML_MODEL_STATUS_LABELS } from '../../models/ml-model-labels';

const STATUS_TONES: Record<ModelVersionStatus, BadgeTone> = {
  experimental: 'warning',
  evaluation: 'neutral',
  approved: 'success',
  obsolete: 'muted',
};

@Component({
  imports: [Badge],
  selector: 'app-model-status-badge',
  template: '<app-badge [label]="label()" [tone]="tone()" />',
})
export class ModelStatusBadge {
  readonly status = input.required<ModelVersionStatus>();

  readonly label = computed(() => ML_MODEL_STATUS_LABELS[this.status()] ?? this.status());

  readonly tone = computed<BadgeTone>(() => STATUS_TONES[this.status()] ?? 'neutral');
}
