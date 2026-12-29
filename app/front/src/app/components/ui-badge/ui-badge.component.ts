import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiBadgeTone } from './interface/ui-badge.interface';
import { UI_BADGE_DEFAULTS } from './const/ui-badge.const';
import { UiBadgeService } from './service/ui-badge.service';

@Component({
  selector: 'ui-badge',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-badge.component.html',
  styleUrl: './ui-badge.component.css',
})
export class UiBadgeComponent {
  private readonly badgeService = inject(UiBadgeService);

  @Input() label = '';
  @Input() tone: UiBadgeTone = UI_BADGE_DEFAULTS.tone;
  @Input() pulse = false;
  @Input() clickable = false;
  @Input() active = false;

  @Output() selected = new EventEmitter<void>();

  get badgeClasses(): string {
    return this.badgeService.getClasses(this.tone, this.clickable, this.active);
  }

  onClick(): void {
    if (this.clickable) this.selected.emit();
  }
}
