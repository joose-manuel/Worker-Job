import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { UiPixelArenaService } from '@components/ui-pixel-arena/service/ui-pixel-arena.service';
import { UiToastComponent } from '@components/ui-toast/ui-toast.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { UiPixelDevBgComponent } from '@components/ui-pixel-dev-bg/ui-pixel-dev-bg.component';
import { DescargaPuenteComponent } from './components/descarga-puente/descarga-puente.component';
import { TEMA_LISTAS } from './const';
import { OrquestadorStoreService } from './service';

/** Marco del orquestador: apartados, descarga del puente y avisos. */
@Component({
  selector: 'app-orquestador',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, UiToastComponent, DescargaPuenteComponent, UiPixelDevBgComponent],
  templateUrl: './orquestador.component.html',
  styleUrl: './orquestador.component.css',
  // Los espacios viven en el navegador: el HTML del servidor nunca coincide con
  // ellos y, al reutilizarlo, Angular duplicaba tarjetas y perdía los clics.
  host: { ngSkipHydration: 'true' },
})
export class OrquestadorComponent implements OnInit, OnDestroy {
  readonly store = inject(OrquestadorStoreService);
  readonly toast = inject(UiToastService);
  private readonly arena = inject(UiPixelArenaService);

  private readonly router = inject(Router);

  /** El espacio de trabajo ocupa toda la pantalla, sin desplazamiento propio. */
  get enEspacio(): boolean {
    return this.router.url.startsWith('/orquestador/espacio/');
  }

  /** Crear y trabajar ocultan los apartados para no distraer. */
  get inmersiva(): boolean {
    return this.enEspacio || this.router.url.startsWith('/orquestador/nuevo');
  }

  readonly apartados = [
    { path: '/orquestador', label: 'Espacios', icon: 'pi pi-th-large', exacto: true },
    { path: '/orquestador/agentes', label: 'Agentes', icon: 'pi pi-users', exacto: false },
    { path: '/orquestador/modelos', label: 'Modelos', icon: 'pi pi-microchip-ai', exacto: false },
    { path: '/orquestador/equipo', label: 'Equipo', icon: 'pi pi-share-alt', exacto: false },
  ];

  ngOnInit(): void {
    if (!this.enEspacio) this.arena.setTheme(TEMA_LISTAS);
  }

  ngOnDestroy(): void {
    this.toast.hide();
  }
}
