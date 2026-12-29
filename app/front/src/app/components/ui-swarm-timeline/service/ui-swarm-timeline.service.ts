import { Injectable } from '@angular/core';
import { SwarmStepStatus } from '../interface/ui-swarm-timeline.interface';

@Injectable({ providedIn: 'root' })
export class UiSwarmTimelineService {
  stateLabel(status: SwarmStepStatus): string {
    if (status === 'active') return 'running';
    return status;
  }
}
