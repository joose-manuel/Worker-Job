import { Injectable } from '@angular/core';
import { ChatMessageTone } from '../interface/ui-chat-message.interface';

@Injectable({ providedIn: 'root' })
export class UiChatMessageService {
  toneClass(tone: ChatMessageTone): string {
    return `tone-${tone}`;
  }
}
