import { Injectable } from '@angular/core';
import { UiBadgeTone } from '../interface/ui-badge.interface';

@Injectable({ providedIn: 'root' })
export class UiBadgeService {
  getClasses(tone: UiBadgeTone, clickable: boolean, active: boolean): string {
    return `ui-badge tone-${tone}${clickable ? ' is-clickable' : ''}${active ? ' is-active' : ''}`;
  }
}
