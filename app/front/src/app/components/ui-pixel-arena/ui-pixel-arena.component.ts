import { isPlatformBrowser, CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  PLATFORM_ID,
  SimpleChanges,
  ViewChild,
  inject,
} from '@angular/core';
import { FrameContext, FrameLoopService } from '@core/services/frame-loop.service';
import {
  DEFAULT_ACTIVE_PALETTE,
  DEFAULT_IDLE_PALETTE,
  DEFAULT_VIOLET_PALETTE,
  UI_PIXEL_ARENA_DEFAULTS,
} from './const/ui-pixel-arena.const';
import { PixelArenaVariant, PixelSpark } from './interface/ui-pixel-arena.interface';
import { UiPixelArenaService } from './service/ui-pixel-arena.service';

@Component({
  selector: 'ui-pixel-arena',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-pixel-arena.component.html',
  styleUrl: './ui-pixel-arena.component.css',
})
export class UiPixelArenaComponent implements AfterViewInit, OnChanges, OnDestroy {
  private readonly arenaService = inject(UiPixelArenaService);
  private readonly frameLoop = inject(FrameLoopService);
  private readonly isBrowser: boolean;

  @ViewChild('arenaRef', { static: true }) arenaRef!: ElementRef<HTMLDivElement>;
  @ViewChild('canvasRef', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() surge = false;
  @Input() cellSize = UI_PIXEL_ARENA_DEFAULTS.cellSize;
  @Input() gapSize = UI_PIXEL_ARENA_DEFAULTS.gapSize;
  @Input() speed = UI_PIXEL_ARENA_DEFAULTS.speed;
  @Input() baseEnergy = UI_PIXEL_ARENA_DEFAULTS.baseEnergy;
  @Input() sparksCount = UI_PIXEL_ARENA_DEFAULTS.sparksCount;
  @Input() idlePalette: string[] = DEFAULT_IDLE_PALETTE;
  @Input() activePalette: string[] = DEFAULT_ACTIVE_PALETTE;
  @Input() secondaryPalette: string[] = DEFAULT_VIOLET_PALETTE;
  @Input() variant: PixelArenaVariant = 'wave';
  @Input() syncGlobalSurge = true;
  @Input() useGlobalTheme = false;
  /** Pausa el loop completamente (0% CPU) cuando está oculto o desactivado en Configuración. */
  @Input() paused = false;

  private unsubscribeLoop: (() => void) | null = null;
  private resizeObserver?: ResizeObserver;
  private ctx: CanvasRenderingContext2D | null = null;
  private time = 0;
  private surgeBlend = 0;
  private sparks: PixelSpark[] = [];
  private viewW = 0;
  private viewH = 0;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser) return;
    this.ctx = this.canvasRef.nativeElement.getContext('2d', { alpha: true });
    this.sparks = this.arenaService.createSparks(this.sparksCount);
    this.surgeBlend = this.surge ? 1 : 0;
    if (this.syncGlobalSurge) this.arenaService.setGlobalSurge(this.surge);
    this.resize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.arenaRef.nativeElement);
    }

    this.syncLoopSubscription();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['sparksCount'] && this.isBrowser) {
      this.sparks = this.arenaService.createSparks(this.sparksCount);
    }
    if (changes['surge'] && this.isBrowser && this.syncGlobalSurge) {
      this.arenaService.setGlobalSurge(this.surge);
    }
    if (changes['paused'] && this.isBrowser) {
      this.syncLoopSubscription();
    }
  }

  ngOnDestroy(): void {
    this.stopLoop();
    this.resizeObserver?.disconnect();
    if (this.syncGlobalSurge) this.arenaService.setGlobalSurge(false);
  }

  private syncLoopSubscription(): void {
    if (this.paused) {
      this.stopLoop();
      if (this.ctx && this.viewW > 0 && this.viewH > 0) {
        this.ctx.clearRect(0, 0, this.viewW, this.viewH);
      }
      return;
    }
    if (!this.unsubscribeLoop && this.ctx) {
      this.unsubscribeLoop = this.frameLoop.subscribe(this.onFrame);
    }
  }

  private stopLoop(): void {
    if (this.unsubscribeLoop) {
      this.unsubscribeLoop();
      this.unsubscribeLoop = null;
    }
  }

  private resize(): void {
    const arena = this.arenaRef.nativeElement;
    const canvas = this.canvasRef.nativeElement;
    const rect = arena.getBoundingClientRect();
    if (!rect.width || !rect.height || !this.ctx) return;

    // dpr = 1 en pixel-art mantiene píxeles nítidos y ahorra 4x de fillrate
    this.viewW = Math.floor(rect.width);
    this.viewH = Math.floor(rect.height);
    canvas.width = this.viewW;
    canvas.height = this.viewH;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private readonly onFrame = (frame: FrameContext): void => {
    if (!this.ctx || this.viewW <= 0 || this.viewH <= 0) return;

    const theme = this.useGlobalTheme ? this.arenaService.theme$.value : null;
    const effectiveSurge = theme ? theme.surge : this.surge;
    const target = effectiveSurge ? 1 : 0;
    const easing = target > this.surgeBlend ? 0.13 : 0.045;
    this.surgeBlend += (target - this.surgeBlend) * Math.min(1, easing * frame.dt);

    const effSpeed = theme ? theme.speed : this.speed;
    this.time += (0.018 + this.surgeBlend * 0.048) * effSpeed * frame.dt;

    const desiredSparks = theme ? theme.sparksCount : this.sparksCount;
    if (this.sparks.length !== desiredSparks) {
      this.sparks = this.arenaService.createSparks(desiredSparks);
    }

    this.arenaService.drawFrame(
      this.ctx,
      this.viewW,
      this.viewH,
      this.time,
      this.surgeBlend,
      this.sparks,
      {
        cellSize: theme ? theme.cellSize : this.cellSize,
        gapSize: theme ? theme.gapSize : this.gapSize,
        speed: effSpeed,
        baseEnergy: theme ? theme.baseEnergy : this.baseEnergy,
        sparksCount: desiredSparks,
        idlePalette: this.idlePalette,
        activePalette: theme ? theme.activePalette : this.activePalette,
        secondaryPalette: theme ? theme.secondaryPalette : this.secondaryPalette,
        variant: theme ? theme.variant : this.variant,
      },
      frame.dt,
      frame.quality,
    );
  };
}
