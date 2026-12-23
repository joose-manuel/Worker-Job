import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { T } from '@core/const';
import { LAST_UPDATED_FORMAT, PRIVACY_SECTIONS } from './privacy/const';
import { PrivacySection } from './privacy/interfaces';

@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './privacy/privacy.component.html',
  styleUrl: './privacy/privacy.component.css',
})
export class PrivacyComponent {
  readonly t = T.privacy;
  readonly common = T.common;
  readonly developer = T.common.developer;
  readonly lastUpdatedFormat = LAST_UPDATED_FORMAT;
  readonly today = new Date();

  /**
   * Las secciones salen de `./privacy/const`, no del HTML: el texto está
   * centralizado y la plantilla solo maqueta.
   */
  readonly sections: PrivacySection[] = PRIVACY_SECTIONS;
}
