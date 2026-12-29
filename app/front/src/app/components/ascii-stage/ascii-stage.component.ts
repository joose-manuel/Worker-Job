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
import { ASCII_SCENES } from './const/ascii-stage.const';
import {
  AsciiConcreteScene,
  AsciiSceneId,
  AsciiSceneMeta,
  AsciiStageMode,
} from './interface/ascii-stage.interface';
import { AsciiStageService } from './service/ascii-stage.service';

@Component({
  selector: 'app-ascii-stage',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ascii-stage.component.html',
  styleUrl: './ascii-stage.component.css',
})
export class AsciiStageComponent implements AfterViewInit, OnChanges, OnDestroy {
  private readonly service = inject(AsciiStageService);
  private readonly frameLoop = inject(FrameLoopService);
  private readonly isBrowser: boolean;

  @ViewChild('asciiPre') preRef?: ElementRef<HTMLPreElement>;

  /** `'text3d'` anima una palabra letra por letra en 3D; `'scene'` muestra figuras 3D. */
  @Input() mode: AsciiStageMode = 'text3d';
  /** Palabra a componer en 3D ASCII cuando `mode === 'text3d'`. */
  @Input() text = 'BIENVENIDA';
  /** Escena activa cuando `mode === 'scene'`. */
  @Input() scene: AsciiSceneId = 'auto';
  /** Columnas ASCII de ancho. */
  @Input() cols = 114;
  /** Filas ASCII de alto. */
  @Input() rows = 22;
  /** Velocidad de animación (0.65 = lenta y suave). */
  @Input() speed = 0.65;
  /** Muestra barra superior estilo Command Prompt (`false` = completamente sin marco). */
  @Input() showChrome = false;
  /** Muestra botones de control. */
  @Input() showControls = false;
  /** Muestra cursor inferior. */
  @Input() showFooter = false;
  /** Color de texto ASCII (`mono` blanco CMD o `phosphor` verde terminal). */
  @Input() tint: 'mono' | 'phosphor' = 'mono';
  /** Tamaño tipográfico para `mode === 'text3d'`. */
  @Input() size: 'hero' | 'md' | 'sm' = 'hero';
  /** Alineación horizontal del bloque ASCII. */
  @Input() align: 'center' | 'left' = 'center';
  /** Desfase inicial de fase (en segundos) para sincronizar varias líneas suavemente. */
  @Input() phaseOffset = 0;

  readonly scenes = ASCII_SCENES;
  activeSceneId: AsciiSceneId = 'auto';
  currentConcrete: AsciiConcreteScene = 'torus';
  paused = false;

  private unsubLoop: (() => void) | null = null;
  private elapsedSec = 0;
  private accumMs = 0;
  private viewReady = false;
  private lastSceneIdx = 0;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  get activeMeta(): AsciiSceneMeta {
    return (
      ASCII_SCENES.find((s) => s.id === this.currentConcrete) ?? ASCII_SCENES[0]
    );
  }

  ngOnChanges(): void {
    this.activeSceneId = this.scene;
    if (this.scene !== 'auto') {
      this.currentConcrete = this.scene;
    }
    if (this.viewReady && this.isBrowser) {
      this.drawImmediate();
    }
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.activeSceneId = this.scene;
    if (this.scene !== 'auto') {
      this.currentConcrete = this.scene;
    }
    if (!this.isBrowser) return;
    this.drawImmediate();
    this.startLoop();
  }

  ngOnDestroy(): void {
    this.stopLoop();
  }

  selectScene(id: AsciiSceneId): void {
    this.activeSceneId = id;
    if (id !== 'auto') {
      this.currentConcrete = id;
    }
    this.drawImmediate();
  }

  togglePause(): void {
    this.paused = !this.paused;
  }

  private startLoop(): void {
    this.stopLoop();
    const frameIntervalMs = 38; // ~26 FPS fluidos y suaves
    this.unsubLoop = this.frameLoop.subscribe((frame) => {
      if (this.paused) return;
      this.elapsedSec += (frame.deltaMs / 1000) * this.speed;
      this.accumMs += frame.deltaMs;
      if (this.accumMs < frameIntervalMs) return;
      this.accumMs = 0;

      if (this.mode === 'scene' && this.activeSceneId === 'auto') {
        const idx = Math.floor(this.elapsedSec / 6.5) % ASCII_SCENES.length;
        if (idx !== this.lastSceneIdx) {
          this.lastSceneIdx = idx;
          this.currentConcrete = ASCII_SCENES[idx].id;
        }
      }

      this.drawImmediate();
    });
  }

  private stopLoop(): void {
    if (this.unsubLoop) {
      this.unsubLoop();
      this.unsubLoop = null;
    }
  }

  private drawImmediate(): void {
    const el = this.preRef?.nativeElement;
    if (!el) return;
    el.textContent =
      this.mode === 'text3d'
        ? this.service.renderText3d(
            this.text,
            this.cols,
            this.rows,
            this.elapsedSec + this.phaseOffset,
          )
        : this.service.renderFrame(
            this.currentConcrete,
            this.cols,
            this.rows,
            this.elapsedSec + this.phaseOffset,
          );
  }
}
