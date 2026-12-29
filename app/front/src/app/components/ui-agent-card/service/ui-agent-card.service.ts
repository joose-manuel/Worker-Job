import { Injectable } from '@angular/core';
import { AgentTone } from '../interface/ui-agent-card.interface';

@Injectable({ providedIn: 'root' })
export class UiAgentCardService {
  getCardClass(tone: AgentTone, active: boolean): string {
    return `agent-card tone-${tone}${active ? ' is-active' : ''}`;
  }
}
