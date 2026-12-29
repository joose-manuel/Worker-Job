import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CookieConsentComponent } from '@components/cookie-consent/cookie-consent.component';
import { KeepAliveService } from './core/services/keep-alive.service';
import { ScrollDiscretoService } from './core/services/scroll-discreto.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, CookieConsentComponent],
  template: '<router-outlet />\n<app-cookie-consent />',
})
export class AppComponent implements OnInit {
  constructor(
    private readonly keepAlive: KeepAliveService,
    private readonly scroll: ScrollDiscretoService,
  ) {}

  ngOnInit(): void {
    this.keepAlive.start();
    this.scroll.start();
  }
}
