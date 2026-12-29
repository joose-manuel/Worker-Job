import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AgentSpriteId, AgentTone } from './interface/ui-agent-card.interface';
import { UI_AGENT_CARD_DEFAULTS } from './const/ui-agent-card.const';
import { UiAgentCardService } from './service/ui-agent-card.service';

@Component({
  selector: 'ui-agent-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-agent-card.component.html',
  styleUrl: './ui-agent-card.component.css',
})
export class UiAgentCardComponent {
  private readonly agentService = inject(UiAgentCardService);

  @Input() name = '';
  @Input() role = '';
  @Input() tag?: string;
  @Input() sprite: AgentSpriteId = UI_AGENT_CARD_DEFAULTS.sprite;
  @Input() tone: AgentTone = UI_AGENT_CARD_DEFAULTS.tone;
  @Input() active = false;

  @Output() triggered = new EventEmitter<void>();

  get cardClasses(): string {
    return this.agentService.getCardClass(this.tone, this.active);
  }
}
