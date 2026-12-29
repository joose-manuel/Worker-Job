import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { ChatMessageSender, ChatMessageTone } from './interface/ui-chat-message.interface';
import { UI_CHAT_MESSAGE_DEFAULTS } from './const/ui-chat-message.const';
import { UiChatMessageService } from './service/ui-chat-message.service';

@Component({
  selector: 'ui-chat-message',
  standalone: true,
  imports: [CommonModule, UiBadgeComponent, UiButtonComponent],
  templateUrl: './ui-chat-message.component.html',
  styleUrl: './ui-chat-message.component.css',
})
export class UiChatMessageComponent {
  private readonly msgService = inject(UiChatMessageService);

  @Input() sender: ChatMessageSender = UI_CHAT_MESSAGE_DEFAULTS.sender;
  @Input() agentName?: string;
  @Input() model?: string;
  @Input() content = '';
  @Input() streaming = false;
  @Input() tone: ChatMessageTone = UI_CHAT_MESSAGE_DEFAULTS.tone;
  @Input() citations: string[] = [];
  @Input() actionLabel?: string;

  @Output() actionClick = new EventEmitter<void>();

  get toneClass(): string {
    return this.msgService.toneClass(this.tone);
  }
}
