import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { T } from '@core/const';
import { CookieConsentService } from './cookie-consent/service';

@Component({
  selector: 'app-cookie-consent',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './cookie-consent/cookie-consent.component.html',
  styleUrl: './cookie-consent/cookie-consent.component.css',
})
export class CookieConsentComponent implements OnInit {
  private readonly service = inject(CookieConsentService);

  visible = false;
  readonly t = T.cookieConsent;

  ngOnInit() {
    this.visible = this.service.isPending();
  }

  accept() {
    this.service.accept();
    this.visible = false;
  }

  reject() {
    this.service.reject();
    this.visible = false;
  }
}
