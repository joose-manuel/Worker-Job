import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiModalComponent } from '@components/ui-modal/ui-modal.component';
import { PROVEEDORES } from '../../const';
import { PuenteProviderStatus, PuenteWsService } from '../../service';

interface DescargaSistema {
  id: string;
  label: string;
  icon: string;
  archivo: string;
  url: string;
  nota: string;
}

@Component({
  selector: 'app-descarga-puente',
  standalone: true,
  imports: [CommonModule, UiButtonComponent, UiModalComponent],
  templateUrl: './descarga-puente.component.html',
  styleUrl: './descarga-puente.component.css',
})
export class DescargaPuenteComponent {
  readonly puente = inject(PuenteWsService);
  @Input() open = false;
  @Output() closed = new EventEmitter<void>();

  readonly proveedores = PROVEEDORES;
  readonly sistemas: DescargaSistema[] = [
    {
      id: 'win',
      label: 'Windows',
      icon: 'pi pi-microsoft',
      archivo: 'nexo-puente.exe',
      url: '/downloads/nexo-puente.exe',
      nota: 'Ejecutable nativo con isla flotante superior y WebSocket en ws://127.0.0.1:4317/ws.',
    },
    {
      id: 'mac-arm',
      label: 'macOS (Apple Silicon)',
      icon: 'pi pi-apple',
      archivo: 'nexo-puente-macos-arm64.tar.gz',
      url: '/downloads/nexo-puente-macos-arm64.tar.gz',
      nota: 'Descomprime y abre Iniciar-Nexo-Puente.command (M1 / M2 / M3 / M4).',
    },
    {
      id: 'mac-x64',
      label: 'macOS (Intel)',
      icon: 'pi pi-apple',
      archivo: 'nexo-puente-macos-amd64.tar.gz',
      url: '/downloads/nexo-puente-macos-amd64.tar.gz',
      nota: 'Descomprime y abre Iniciar-Nexo-Puente.command en Mac Intel.',
    },
  ];

  readonly pasos = [
    'Descarga el puente para tu sistema operativo y ejecútalo en tu PC.',
    'Aparecerá la isla flotante minimalista arriba de tu pantalla.',
    'Esta web se conectará sola por WebSocket (ws://127.0.0.1:4317/ws).',
    'Pulsa «Probar» en cualquiera de tus IAs detectadas para confirmar respuesta y tokens.',
  ];

  sistema = this.sistemas[0];
  descargado = false;

  descargar(): void {
    this.descargado = true;
    if (typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = this.sistema.url;
    a.download = this.sistema.archivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  estadoCli(id: string): PuenteProviderStatus | undefined {
    return this.puente.proveedor(id);
  }

  probar(id: string): void {
    this.puente.probarProveedor(id);
  }

  cerrar(): void {
    this.descargado = false;
    this.closed.emit();
  }
}
