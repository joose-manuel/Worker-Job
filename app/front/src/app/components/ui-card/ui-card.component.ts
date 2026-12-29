import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiCardAccent, UiCardPadding } from './interface/ui-card.interface';
import { UI_CARD_DEFAULTS } from './const/ui-card.const';
import { UiCardService } from './service/ui-card.service';

@Component({
  selector: 'ui-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-card.component.html',
  styleUrl: './ui-card.component.css',
})
export class UiCardComponent {
  private readonly cardService = inject(UiCardService);

  @Input() title?: string;
  @Input() subtitle?: string;
  @Input() tag?: string;
  @Input() accent: UiCardAccent = UI_CARD_DEFAULTS.accent;
  @Input() padding: UiCardPadding = UI_CARD_DEFAULTS.padding;
  @Input() hoverable = false;

  get cardClasses(): string {
    return this.cardService.getClasses(this.accent, this.padding, this.hoverable);
  }
}
