import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SwarmStep, SwarmStepStatus } from './interface/ui-swarm-timeline.interface';
import { UI_SWARM_DEFAULTS } from './const/ui-swarm-timeline.const';
import { UiSwarmTimelineService } from './service/ui-swarm-timeline.service';

@Component({
  selector: 'ui-swarm-timeline',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-swarm-timeline.component.html',
  styleUrl: './ui-swarm-timeline.component.css',
})
export class UiSwarmTimelineComponent {
  private readonly swarmService = inject(UiSwarmTimelineService);

  @Input() title = UI_SWARM_DEFAULTS.title;
  @Input() subtitle = UI_SWARM_DEFAULTS.subtitle;
  @Input() steps: SwarmStep[] = [];

  labelFor(status: SwarmStepStatus): string {
    return this.swarmService.stateLabel(status);
  }
}
