import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, NgZone, PLATFORM_ID, inject } from '@angular/core';

/** Mismo tiempo que usa el menú lateral. */
const OCULTAR_MS = 1100;

/**
 * Barras de desplazamiento discretas en toda la app: solo se ven mientras se
 * desplaza y desaparecen al soltar. Marca el elemento con `is-scrolling`;
 * el estilo está en styles.css.
 */
@Injectable({ providedIn: 'root' })
export class ScrollDiscretoService {
  private readonly doc = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
  private iniciado = false;

  start(): void {
    if (!this.isBrowser || this.iniciado) return;
    this.iniciado = true;
    this.zone.runOutsideAngular(() =>
      this.doc.addEventListener('scroll', (ev) => this.marcar(ev.target), { capture: true, passive: true }),
    );
  }

  private marcar(target: EventTarget | null): void {
    const el = target instanceof Element ? target : this.doc.documentElement;
    clearTimeout(this.timers.get(el));
    el.classList.add('is-scrolling');
    this.timers.set(el, setTimeout(() => el.classList.remove('is-scrolling'), OCULTAR_MS));
  }
}
