import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  inject,
} from '@angular/core';
import { FrameLoopService } from '@core/services/frame-loop.service';
import {
  CODE_DECOR_TOKENS,
  GEIST_MOSAIC_TILES,
  PIXEL_SHAPE_CYCLE,
} from './const/pixel-display.const';
import {
  MosaicPatternKind,
  PixelCell,
  PixelGlyphStyle,
  PixelShape,
} from './interface/pixel-display.interface';

import { PixelDisplayService } from './service/pixel-display.service';

@Component({
  selector: 'app-pixel-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pixel-display.component.html',
  styleUrl: './pixel-display.component.css',
})
export class PixelDisplayComponent implements AfterViewInit, OnChanges, OnDestroy {
  private readonly service = inject(PixelDisplayService);
  private readonly frameLoop = inject(FrameLoopService);
  private readonly isBrowser: boolean;

  @ViewChild('pixelCanvas') canvasRef?: ElementRef<HTMLCanvasElement>;

  /** Texto a renderizar (usa `\n` o `|` para múltiples filas, ej: "NEXO|STUDY"). */
  @Input() text = 'NEXO|STUDY';
  /** Estilo fijo o `'mixed'` (mezcla varios diseños simultáneos y los anima en bucle). */
  @Input() variant: PixelGlyphStyle = 'mixed';
  /** Color principal de las letras bitmap. */
  @Input() color = '#ffffff';
  /** Color de acento para símbolos de programación (/, <, >, {, }). */
  @Input() accentColor = '#4ade80';
  /** Tamaño de cada celda píxel en px lógicos. */
  @Input() cellSize = 11;
  /** Píxeles decorativos dispersos. */
  @Input() scatter = false;
  /** Activa el bucle infinito de morphing de estilos y barrido a 60 FPS. */
  @Input() loop = true;
  /** Velocidad del bucle (1 = normal). */
  @Input() loopSpeed = 1;
  /** Muestra el mosaico de patrones geométricos de colores estilo Geist Pixel Patterns. */
  @Input() mosaic = false;
  /** Muestra chips de objetos de programación alrededor del póster. */
  @Input() showCodeObjects = false;
  @Input() codeObjects: string[] = CODE_DECOR_TOKENS;

  canvasWidth = 320;
  canvasHeight = 120;

  private cells: PixelCell[] = [];
  private gridWidth = 1;
  private gridHeight = 7;
  private padX = 12;
  private padY = 10;

  private ctx: CanvasRenderingContext2D | null = null;
  private mosaicCache: HTMLCanvasElement | null = null;
  private unsubLoop: (() => void) | null = null;
  private elapsedSec = 0;
  private viewReady = false;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
    this.rebuildGeometry();
  }

  ngOnChanges(): void {
    this.rebuildGeometry();
    if (this.viewReady && this.isBrowser) {
      this.setupCanvas();
      this.renderFrame();
      this.syncLoop();
    }
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    if (!this.isBrowser) return;
    this.setupCanvas();
    this.renderFrame();
    this.syncLoop();
  }

  ngOnDestroy(): void {
    this.stopLoop();
  }

  private rebuildGeometry(): void {
    const res = this.service.buildGlyphs(this.text, this.variant, this.scatter);
    this.cells = res.cells;
    this.gridWidth = res.width;
    this.gridHeight = res.height;

    this.padX = this.mosaic ? Math.round(this.cellSize * 2.4) : Math.round(this.cellSize * 0.6);
    this.padY = this.mosaic ? Math.round(this.cellSize * 1.9) : Math.round(this.cellSize * 0.5);

    this.canvasWidth = Math.max(80, Math.round(this.gridWidth * this.cellSize + this.padX * 2));
    this.canvasHeight = Math.max(40, Math.round(this.gridHeight * this.cellSize + this.padY * 2));
  }

  private setupCanvas(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(this.canvasWidth * dpr);
    canvas.height = Math.round(this.canvasHeight * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx = ctx;

    if (this.mosaic) {
      this.buildMosaicCache();
    } else {
      this.mosaicCache = null;
    }
  }

  /** Pre-renderiza el mosaico colorido de patrones geométricos una sola vez para máximo rendimiento. */
  private buildMosaicCache(): void {
    const off = document.createElement('canvas');
    off.width = this.canvasWidth;
    off.height = this.canvasHeight;
    const g = off.getContext('2d');
    if (!g) return;

    // Fondo base oscuro
    g.fillStyle = '#050606';
    g.fillRect(0, 0, this.canvasWidth, this.canvasHeight);

    const rows = GEIST_MOSAIC_TILES.length;
    const cols = GEIST_MOSAIC_TILES[0].length;
    const tileW = this.canvasWidth / cols;
    const tileH = this.canvasHeight / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = GEIST_MOSAIC_TILES[r][c];
        const x0 = Math.floor(c * tileW);
        const y0 = Math.floor(r * tileH);
        const w = Math.ceil(tileW) + 1;
        const h = Math.ceil(tileH) + 1;

        g.save();
        g.beginPath();
        g.rect(x0, y0, w, h);
        g.clip();

        // Suave resplandor de fondo del mosaico
        g.fillStyle = tile.color;
        g.globalAlpha = tile.alpha * 0.24;
        g.fillRect(x0, y0, w, h);

        // Patrón geométrico nítido dentro del mosaico
        g.globalAlpha = tile.alpha;
        this.drawTilePattern(g, tile.pattern, tile.color, x0, y0, w, h);

        // Borde sutil de separación entre mosaicos
        g.globalAlpha = 0.14;
        g.strokeStyle = '#000000';
        g.lineWidth = 1;
        g.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
        g.restore();
      }
    }

    // Viñeta sutil para fundir bordes oscuros del póster
    const grad = g.createLinearGradient(0, 0, this.canvasWidth, 0);
    grad.addColorStop(0, 'rgba(5, 6, 6, 0.22)');
    grad.addColorStop(0.15, 'rgba(5, 6, 6, 0)');
    grad.addColorStop(0.85, 'rgba(5, 6, 6, 0.08)');
    grad.addColorStop(1, 'rgba(5, 6, 6, 0.42)');
    g.fillStyle = grad;
    g.fillRect(0, 0, this.canvasWidth, this.canvasHeight);

    this.mosaicCache = off;
  }

  private drawTilePattern(
    g: CanvasRenderingContext2D,
    kind: MosaicPatternKind,
    color: string,
    x0: number,
    y0: number,
    w: number,
    h: number,
  ): void {
    g.fillStyle = color;
    g.strokeStyle = color;
    const step = 7;

    if (kind === 'hline') {
      for (let y = y0 + 2; y < y0 + h; y += 5) {
        g.fillRect(x0, y, w, 2);
      }
      return;
    }

    if (kind === 'diag') {
      g.lineWidth = 1.6;
      g.beginPath();
      for (let offset = -h; offset < w + h; offset += 7) {
        g.moveTo(x0 + offset, y0 + h);
        g.lineTo(x0 + offset + h, y0);
      }
      g.stroke();
      return;
    }

    if (kind === 'dots') {
      for (let y = y0 + 3; y < y0 + h; y += step) {
        for (let x = x0 + 3; x < x0 + w; x += step) {
          g.fillRect(x, y, 2.4, 2.4);
        }
      }
      return;
    }

    if (kind === 'circles') {
      for (let y = y0 + 4; y < y0 + h; y += step) {
        for (let x = x0 + 4; x < x0 + w; x += step) {
          g.beginPath();
          g.arc(x, y, 1.8, 0, Math.PI * 2);
          g.fill();
        }
      }
      return;
    }

    if (kind === 'grid') {
      g.lineWidth = 1;
      g.beginPath();
      for (let x = x0; x <= x0 + w; x += step) {
        g.moveTo(x + 0.5, y0);
        g.lineTo(x + 0.5, y0 + h);
      }
      for (let y = y0; y <= y0 + h; y += step) {
        g.moveTo(x0, y + 0.5);
        g.lineTo(x0 + w, y + 0.5);
      }
      g.stroke();
      return;
    }

    if (kind === 'tri') {
      for (let y = y0 + 2; y < y0 + h; y += step + 1) {
        for (let x = x0 + 2; x < x0 + w; x += step + 1) {
          g.beginPath();
          g.moveTo(x + 2.5, y);
          g.lineTo(x + 5, y + 4.6);
          g.lineTo(x, y + 4.6);
          g.closePath();
          g.fill();
        }
      }
      return;
    }

    // cross
    for (let y = y0 + 3; y < y0 + h; y += step + 1) {
      for (let x = x0 + 3; x < x0 + w; x += step + 1) {
        g.fillRect(x + 1.5, y, 1.4, 4.4);
        g.fillRect(x, y + 1.5, 4.4, 1.4);
      }
    }
  }

  private syncLoop(): void {
    this.stopLoop();
    if (!this.loop || !this.isBrowser) return;
    this.unsubLoop = this.frameLoop.subscribe((frame) => {
      this.elapsedSec += (frame.deltaMs / 1000) * this.loopSpeed;
      this.renderFrame();
    });
  }

  private stopLoop(): void {
    if (this.unsubLoop) {
      this.unsubLoop();
      this.unsubLoop = null;
    }
  }

  private renderFrame(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.canvasWidth;
    const h = this.canvasHeight;
    ctx.clearRect(0, 0, w, h);

    // 1. Fondo mosaico opcional estilo Geist Pixel Patterns
    if (this.mosaic && this.mosaicCache) {
      ctx.drawImage(this.mosaicCache, 0, 0, w, h);

      // Barrido luminoso suave en bucle sobre el mosaico
      if (this.loop) {
        const sweepX = ((this.elapsedSec * 95) % (w + 260)) - 130;
        const sheen = ctx.createLinearGradient(sweepX - 110, 0, sweepX + 110, 0);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.11)');
        sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // 2. Letras bitmap con animación continua de morphing de estilos en bucle
    const s = this.cellSize;
    const cycleLen = PIXEL_SHAPE_CYCLE.length;
    const stepPeriod = 1.9; // segundos por transición de estilo
    const tNorm = this.elapsedSec / stepPeriod;
    const baseEpoch = Math.floor(tNorm);
    const waveProgress = tNorm - baseEpoch; // 0..1 barrido diagonal
    const maxDiag = this.gridWidth + this.gridHeight * 0.6 + 1;

    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i];
      const px = this.padX + cell.x * s;
      const py = this.padY + cell.y * s;

      // Posición normalizada de la celda en la ola diagonal
      const cellDiag = (cell.x + cell.y * 0.55) / maxDiag;
      const distToWave = waveProgress * 1.35 - cellDiag;

      // Determina qué forma tiene la celda en este instante del bucle
      let activeShape: PixelShape = cell.shape;
      let scale = 1;

      if (this.loop) {
        if (this.variant === 'mixed') {
          const passed = distToWave > 0.15 ? 1 : 0;
          const shapeIdx = (cell.charIndex + baseEpoch + passed) % cycleLen;
          activeShape = PIXEL_SHAPE_CYCLE[shapeIdx];

          // Micro-rebote nítido justo cuando la ola transforma el glifo
          const edgeDist = Math.abs(distToWave - 0.15);
          if (edgeDist < 0.16) {
            const p = 1 - edgeDist / 0.16;
            scale = 1 - 0.28 * Math.sin(p * Math.PI);
          }
        } else {
          // Modo estilo fijo: respiración / pulso de onda continuo
          const pulse = Math.sin(this.elapsedSec * 2.8 - cell.x * 0.25 - cell.y * 0.18);
          scale = 0.92 + 0.1 * pulse;
        }
      }

      const fillColor = cell.accent ? this.accentColor : this.color;

      // Sombra dura de 1.5px detrás del blanco sobre el mosaico para contraste tipo póster
      if (this.mosaic) {
        this.drawCellShape(ctx, activeShape, px + 1.4, py + 1.6, s, scale, 'rgba(5, 6, 6, 0.72)');
      }

      this.drawCellShape(ctx, activeShape, px, py, s, scale, fillColor);
    }
  }

  private drawCellShape(
    ctx: CanvasRenderingContext2D,
    shape: PixelShape,
    x: number,
    y: number,
    size: number,
    scale: number,
    fill: string,
  ): void {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const eff = size * Math.max(0.45, scale);
    const half = eff * 0.5;
    const pad = Math.max(0.7, eff * 0.08);
    const inner = eff - pad * 2;

    ctx.fillStyle = fill;
    ctx.strokeStyle = fill;

    switch (shape) {
      case 'square': {
        ctx.fillRect(cx - half + pad, cy - half + pad, inner, inner);
        break;
      }
      case 'line': {
        // Dos franjas horizontales estilo scanline Geist Pixel
        const barH = Math.max(1.4, inner * 0.34);
        ctx.fillRect(cx - half + pad * 0.4, cy - inner * 0.42, eff - pad * 0.8, barH);
        ctx.fillRect(cx - half + pad * 0.4, cy + inner * 0.08, eff - pad * 0.8, barH);
        break;
      }
      case 'circle': {
        ctx.beginPath();
        ctx.arc(cx, cy, inner * 0.48, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'grid': {
        // Sub-cuadrícula 2x2 de micro-píxeles (como la P y e de Geist Pixel)
        const gap = Math.max(1, inner * 0.14);
        const sub = (inner - gap) * 0.5;
        const ox = cx - inner * 0.5;
        const oy = cy - inner * 0.5;
        ctx.fillRect(ox, oy, sub, sub);
        ctx.fillRect(ox + sub + gap, oy, sub, sub);
        ctx.fillRect(ox, oy + sub + gap, sub, sub);
        ctx.fillRect(ox + sub + gap, oy + sub + gap, sub, sub);
        break;
      }
      case 'triangle': {
        ctx.beginPath();
        ctx.moveTo(cx, cy - inner * 0.48);
        ctx.lineTo(cx + inner * 0.5, cy + inner * 0.46);
        ctx.lineTo(cx - inner * 0.5, cy + inner * 0.46);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'cross': {
        const arm = Math.max(1.8, inner * 0.34);
        ctx.fillRect(cx - arm * 0.5, cy - inner * 0.5, arm, inner);
        ctx.fillRect(cx - inner * 0.5, cy - arm * 0.5, inner, arm);
        break;
      }
      case 'outline': {
        const lw = Math.max(1.4, inner * 0.22);
        ctx.lineWidth = lw;
        ctx.strokeRect(
          cx - inner * 0.5 + lw * 0.5,
          cy - inner * 0.5 + lw * 0.5,
          inner - lw,
          inner - lw,
        );
        break;
      }
    }
  }
}
