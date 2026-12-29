import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToolCallStatus } from './interface/ui-tool-call-card.interface';
import { UI_TOOL_CALL_DEFAULTS } from './const/ui-tool-call-card.const';
import { UiToolCallCardService } from './service/ui-tool-call-card.service';

@Component({
  selector: 'ui-tool-call-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-tool-call-card.component.html',
  styleUrl: './ui-tool-call-card.component.css',
})
export class UiToolCallCardComponent {
  private readonly toolService = inject(UiToolCallCardService);

  @Input() toolName = '';
  @Input() status: ToolCallStatus = UI_TOOL_CALL_DEFAULTS.status;
  @Input() durationMs?: number;
  @Input() payload: Record<string, unknown> = {};
  @Input() defaultOpen = false;

  open = false;

  ngOnInit(): void {
    this.open = this.defaultOpen;
  }

  get highlightedPayload(): string {
    return this.toolService.highlightJson(this.payload);
  }
}
