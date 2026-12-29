import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import {
  BAYER_4X4,
  DEFAULT_ACTIVE_PALETTE,
  DEFAULT_VIOLET_PALETTE,
  UI_PIXEL_ARENA_DEFAULTS,
} from '../const/ui-pixel-arena.const';
import {
  PixelArenaConfig,
  PixelArenaTheme,
  PixelSpark,
} from '../interface/ui-pixel-arena.interface';

const DEFAULT_THEME: PixelArenaTheme = {
  variant: 'wave',
  surge: false,
  activePalette: DEFAULT_ACTIVE_PALETTE,
  secondaryPalette: DEFAULT_VIOLET_PALETTE,
  cellSize: UI_PIXEL_ARENA_DEFAULTS.cellSize,
  gapSize: UI_PIXEL_ARENA_DEFAULTS.gapSize,
  speed: UI_PIXEL_ARENA_DEFAULTS.speed,
  baseEnergy: UI_PIXEL_ARENA_DEFAULTS.baseEnergy,
  sparksCount: UI_PIXEL_ARENA_DEFAULTS.sparksCount,
};

/**
 * Motor Canvas 2D optimizado a 60 FPS:
 * - Agrupa todos los rectángulos por color (batching con beginPath + rect + 1 fill por tono).
 * - Precalcula trigonometría en O(cols + rows) en vez de O(cols * rows).
 * - Reutiliza buffers internos para evitar pausas del Garbage Collector.
 */
@Injectable({ providedIn: 'root' })
export class UiPixelArenaService {
  readonly surge$ = new BehaviorSubject<boolean>(false);
  readonly theme$ = new BehaviorSubject<PixelArenaTheme>(DEFAULT_THEME);

  // Buffers reutilizables (evitan asignaciones en cada frame)
  private colWaveA = new Float32Array(0);
  private colWaveB = new Float32Array(0);
  private primaryBuckets: number[][] = [];
  private secondaryBuckets: number[][] = [];

  setGlobalSurge(active: boolean): void {
    if (this.surge$.value !== active) {
      this.surge$.next(active);
    }
    if (this.theme$.value.surge !== active) {
      this.theme$.next({ ...this.theme$.value, surge: active });
    }
  }

  setTheme(partial: Partial<PixelArenaTheme>): void {
    const curr = this.theme$.value;
    const same =
      (partial.variant === undefined || partial.variant === curr.variant) &&
      (partial.surge === undefined || partial.surge === curr.surge) &&
      (partial.cellSize === undefined || partial.cellSize === curr.cellSize) &&
      (partial.gapSize === undefined || partial.gapSize === curr.gapSize) &&
      (partial.speed === undefined || partial.speed === curr.speed) &&
      (partial.baseEnergy === undefined || partial.baseEnergy === curr.baseEnergy) &&
      (partial.sparksCount === undefined || partial.sparksCount === curr.sparksCount) &&
      (partial.activePalette === undefined || partial.activePalette === curr.activePalette) &&
      (partial.secondaryPalette === undefined || partial.secondaryPalette === curr.secondaryPalette);
    if (same) return;

    this.theme$.next({ ...curr, ...partial });
    if (partial.surge !== undefined && this.surge$.value !== partial.surge) {
      this.surge$.next(partial.surge);
    }
  }

  resetTheme(): void {
    this.theme$.next(DEFAULT_THEME);
    if (this.surge$.value) this.surge$.next(false);
  }

  createSparks(count: number): PixelSpark[] {
    return Array.from({ length: Math.max(0, count) }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.0018 + Math.random() * 0.0052,
      bright: Math.random() > 0.35,
    }));
  }

  private ensureBuffers(cols: number, palLen: number): void {
    if (this.colWaveA.length < cols) {
      this.colWaveA = new Float32Array(cols + 32);
      this.colWaveB = new Float32Array(cols + 32);
    }
    while (this.primaryBuckets.length < palLen) this.primaryBuckets.push([]);
    while (this.secondaryBuckets.length < palLen) this.secondaryBuckets.push([]);
    for (let i = 0; i < palLen; i++) {
      this.primaryBuckets[i].length = 0;
      this.secondaryBuckets[i].length = 0;
    }
  }

  private flushBuckets(
    ctx: CanvasRenderingContext2D,
    buckets: number[][],
    colors: string[],
    cell: number,
    baseAlpha: number,
  ): void {
    const len = colors.length;
    for (let i = 0; i < len; i++) {
      const coords = buckets[i];
      if (!coords || coords.length === 0) continue;
      // Los tonos más altos brillan más, usando 1 solo cambio de estado por color
      ctx.globalAlpha = Math.min(1, baseAlpha * (0.62 + ((i + 1) / len) * 0.38));
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      for (let k = 0; k < coords.length; k += 2) {
        ctx.rect(coords[k], coords[k + 1], cell, cell);
      }
      ctx.fill();
    }
  }

  private hexToRgb(hex: string): [number, number, number] {
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
    if (Number.isNaN(n)) return [34, 197, 94];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  private rgba(hex: string, alpha: number): string {
    const [r, g, b] = this.hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
  }

  private lerpHex(hexA: string, hexB: string, t: number): string {
    if (t <= 0.005) return hexA;
    if (t >= 0.995) return hexB;
    const [ar, ag, ab] = this.hexToRgb(hexA);
    const [br, bg, bb] = this.hexToRgb(hexB);
    const r = (ar + (br - ar) * t) | 0;
    const g = (ag + (bg - ag) * t) | 0;
    const b = (ab + (bb - ab) * t) | 0;
    return `rgb(${r},${g},${b})`;
  }

  drawFrame(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    surgeBlend: number,
    sparks: PixelSpark[],
    cfg: PixelArenaConfig,
    dt = 1,
    quality = 1,
  ): void {
    if (cfg.variant === 'aurora') {
      this.drawAurora(ctx, width, height, time, surgeBlend, sparks, cfg, dt, quality);
      return;
    }
    if (cfg.variant === 'cli') {
      this.drawCli(ctx, width, height, time, surgeBlend, sparks, cfg, dt, quality);
      return;
    }
    this.drawWave(ctx, width, height, time, surgeBlend, sparks, cfg, dt, quality);
  }

  /** Onda inferior Bayer 4x4 (Chat principal) — optimizada con batching por color. */
  private drawWave(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    surgeBlend: number,
    sparks: PixelSpark[],
    cfg: PixelArenaConfig,
    dt: number,
    quality: number,
  ): void {
    const cell = Math.max(2, cfg.cellSize);
    const gap = Math.max(1, cfg.gapSize) + (quality < 0.85 ? 2 : 0);
    const pitch = cell + gap;
    const cols = Math.ceil(width / pitch);
    const rows = Math.ceil(height / pitch);

    const idlePal = cfg.idlePalette;
    const primaryPal = cfg.activePalette;
    const secondaryPal = cfg.secondaryPalette.length ? cfg.secondaryPalette : DEFAULT_VIOLET_PALETTE;
    const palLen = idlePal.length;

    const pMid = primaryPal[palLen >> 1] ?? '#22c55e';
    const pHi = primaryPal[primaryPal.length - 1] ?? '#4ade80';
    const sMid = secondaryPal[secondaryPal.length >> 1] ?? '#9333ea';
    const sHi = secondaryPal[secondaryPal.length - 1] ?? '#c084fc';

    const blendedPrimary = idlePal.map((hex, i) =>
      this.lerpHex(hex, primaryPal[i] ?? pHi, surgeBlend),
    );
    const blendedSecondary = idlePal.map((hex, i) =>
      this.lerpHex(hex, secondaryPal[i] ?? sHi, surgeBlend),
    );

    this.ensureBuffers(cols, palLen);
    ctx.clearRect(0, 0, width, height);

    if (surgeBlend > 0.02) {
      const grad1 = ctx.createLinearGradient(0, height * (0.44 - surgeBlend * 0.25), 0, height);
      grad1.addColorStop(0, this.rgba(pMid, 0));
      grad1.addColorStop(0.58, this.rgba(pMid, 0.14 * surgeBlend));
      grad1.addColorStop(1, this.rgba(pHi, 0.34 * surgeBlend));
      ctx.fillStyle = grad1;
      ctx.fillRect(0, 0, width, height);

      const grad2 = ctx.createRadialGradient(
        width * (0.66 + Math.sin(time * 0.45) * 0.16),
        height * 0.9,
        12,
        width * 0.66,
        height * 0.9,
        width * 0.56,
      );
      grad2.addColorStop(0, this.rgba(sHi, 0.34 * surgeBlend));
      grad2.addColorStop(0.5, this.rgba(sMid, 0.16 * surgeBlend));
      grad2.addColorStop(1, this.rgba(sMid, 0));
      ctx.fillStyle = grad2;
      ctx.fillRect(0, 0, width, height);
    }

    const bandHeight = cfg.baseEnergy + surgeBlend * 0.18;
    const invCols = 1 / Math.max(1, cols - 1);
    const invRows = 1 / Math.max(1, rows - 1);
    const waveAmp = 0.75 + surgeBlend * 1.7;
    const powerExp = 1.25 - surgeBlend * 0.25;

    // Precalcula onda por columna en O(cols)
    for (let c = 0; c < cols; c++) {
      const xNorm = c * invCols;
      const w =
        Math.sin(xNorm * 9.0 + time * 1.1) * 0.032 +
        Math.sin(xNorm * 23.0 - time * 1.8) * 0.02 +
        Math.cos(xNorm * 5.0 + time * 0.7) * 0.018;
      this.colWaveA[c] = Math.max(0.08, bandHeight + w * waveAmp);
      this.colWaveB[c] = xNorm * 6.5 - time * 0.9;
    }

    const startRow = Math.max(0, Math.floor((1 - (bandHeight + 0.18)) * (rows - 1)));
    const checkSec = surgeBlend > 0.05;

    for (let r = startRow; r < rows; r++) {
      const yNorm = r * invRows;
      const fromBottom = 1 - yNorm;
      const bayerRow = BAYER_4X4[r & 3];
      const py = r * pitch;
      const ySecPhase = yNorm * 3.0;

      for (let c = 0; c < cols; c++) {
        const reach = this.colWaveA[c];
        const normalized = 1 - fromBottom / reach;
        if (normalized <= 0.02) continue;

        const intensity = Math.pow(normalized, powerExp);
        if (intensity > bayerRow[c & 3] * 0.0625) {
          const idx = Math.min(palLen - 1, (intensity * palLen) | 0);
          const useSec = checkSec && Math.sin(this.colWaveB[c] + ySecPhase) > 0.16;
          const bucket = useSec ? this.secondaryBuckets[idx] : this.primaryBuckets[idx];
          bucket.push(c * pitch, py);
        }
      }
    }

    const baseAlpha = Math.min(1, 0.52 + surgeBlend * 0.48);
    this.flushBuckets(ctx, this.primaryBuckets, blendedPrimary, cell, baseAlpha);
    if (checkSec) {
      this.flushBuckets(ctx, this.secondaryBuckets, blendedSecondary, cell, baseAlpha);
    }

    // Chispas fluidas con fade-in progresivo (sin parpadeo al aparecer)
    if (surgeBlend > 0.08) {
      const sparkFade = Math.min(1, (surgeBlend - 0.08) / 0.45);
      const stepFactor = (0.7 + surgeBlend * 1.8) * cfg.speed * dt;
      ctx.globalAlpha = sparkFade * 0.88;

      ctx.fillStyle = pHi;
      ctx.beginPath();
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.y -= s.speed * stepFactor;
        if (s.y < 0.42) {
          s.y = 1;
          s.x = Math.random();
        }
        if (i % 3 !== 0) {
          ctx.rect((s.x * width) | 0, (s.y * height) | 0, cell, cell);
        }
      }
      ctx.fill();

      ctx.fillStyle = sHi;
      ctx.beginPath();
      for (let i = 0; i < sparks.length; i += 3) {
        const s = sparks[i];
        ctx.rect((s.x * width) | 0, (s.y * height) | 0, cell, cell);
      }
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  /** Aurora exclusiva para Materias — optimizada con batching por color y O(cols + rows). */
  private drawAurora(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    surgeBlend: number,
    sparks: PixelSpark[],
    cfg: PixelArenaConfig,
    dt: number,
    quality: number,
  ): void {
    const cell = Math.max(2, cfg.cellSize);
    const gap = Math.max(2, cfg.gapSize + 2) + (quality < 0.85 ? 2 : 0);
    const pitch = cell + gap;
    const cols = Math.ceil(width / pitch);
    const rows = Math.ceil(height / pitch);

    const primaryPal = cfg.activePalette;
    const secondaryPal = cfg.secondaryPalette.length ? cfg.secondaryPalette : DEFAULT_VIOLET_PALETTE;
    const palLen = Math.min(primaryPal.length, secondaryPal.length);
    const pMid = primaryPal[primaryPal.length >> 1] ?? '#22d3ee';
    const pHi = primaryPal[primaryPal.length - 1] ?? '#67e8f9';
    const sMid = secondaryPal[secondaryPal.length >> 1] ?? '#a78bfa';
    const sHi = secondaryPal[secondaryPal.length - 1] ?? '#e879f9';

    this.ensureBuffers(cols, palLen);
    ctx.clearRect(0, 0, width, height);

    // Dos orbes suaves de aurora
    const cx1 = width * (0.28 + Math.sin(time * 0.35) * 0.14);
    const cy1 = height * (0.22 + Math.cos(time * 0.28) * 0.08);
    const orb1 = ctx.createRadialGradient(cx1, cy1, 10, cx1, cy1, width * (0.42 + surgeBlend * 0.16));
    orb1.addColorStop(0, this.rgba(pHi, 0.16 + surgeBlend * 0.22));
    orb1.addColorStop(0.5, this.rgba(pMid, 0.07 + surgeBlend * 0.11));
    orb1.addColorStop(1, this.rgba(pMid, 0));
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, width, height);

    const cx2 = width * (0.76 + Math.cos(time * 0.32) * 0.12);
    const cy2 = height * (0.8 + Math.sin(time * 0.26) * 0.08);
    const orb2 = ctx.createRadialGradient(cx2, cy2, 10, cx2, cy2, width * (0.4 + surgeBlend * 0.15));
    orb2.addColorStop(0, this.rgba(sHi, 0.14 + surgeBlend * 0.2));
    orb2.addColorStop(0.5, this.rgba(sMid, 0.06 + surgeBlend * 0.1));
    orb2.addColorStop(1, this.rgba(sMid, 0));
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, width, height);

    // Precalcula ondas por columna en O(cols) usando identidad trigonométrica simple
    const invCols = 1 / Math.max(1, cols - 1);
    const invRows = 1 / Math.max(1, rows - 1);
    for (let c = 0; c < cols; c++) {
      const xNorm = c * invCols;
      this.colWaveA[c] = Math.sin(xNorm * 5.2 - time * 0.9);
      this.colWaveB[c] = Math.cos(xNorm * 9.0 + time * 0.65);
    }

    const energyTerm = (cfg.baseEnergy * 0.65 + surgeBlend * 0.36) * 0.45;
    for (let r = 0; r < rows; r++) {
      const yNorm = r * invRows;
      const falloff = (1 - Math.abs(yNorm - 0.5) * 1.15) * 0.55;
      const rowModA = Math.cos(yNorm * 3.8);
      const rowModB = Math.sin(yNorm * 6.0);
      const bayerRow = BAYER_4X4[r & 3];
      const py = r * pitch;
      const secRowBias = yNorm * 4.2 + time * 0.5;

      for (let c = 0; c < cols; c++) {
        const ribbon = (this.colWaveA[c] * rowModA + this.colWaveB[c] * rowModB) * 0.5;
        const val = ribbon * falloff + energyTerm;
        const threshold = bayerRow[c & 3] * 0.0625 + 0.38;

        if (val > threshold) {
          const idx = Math.min(palLen - 1, Math.max(0, ((val - threshold + 0.3) * palLen) | 0));
          const isSec = this.colWaveA[c] + Math.sin(secRowBias) > 0.15;
          const bucket = isSec ? this.secondaryBuckets[idx] : this.primaryBuckets[idx];
          bucket.push(c * pitch, py);
        }
      }
    }

    const baseAlpha = Math.min(0.88, 0.24 + surgeBlend * 0.55);
    this.flushBuckets(ctx, this.primaryBuckets, primaryPal, cell, baseAlpha);
    this.flushBuckets(ctx, this.secondaryBuckets, secondaryPal, cell, baseAlpha);

    // Estrellas flotantes fluidas (2 batch fills en total)
    const sparkStep = (0.35 + surgeBlend * 1.45) * cfg.speed * dt;
    ctx.globalAlpha = Math.min(0.92, 0.32 + surgeBlend * 0.58);

    ctx.fillStyle = pHi;
    ctx.beginPath();
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.y -= s.speed * sparkStep;
      s.x += Math.sin(time * 0.7 + i) * 0.00045 * dt;
      if (s.y < -0.02) {
        s.y = 1.02;
        s.x = Math.random();
      } else if (s.x < 0) {
        s.x = 1;
      } else if (s.x > 1) {
        s.x = 0;
      }
      if ((i & 1) === 0) {
        ctx.rect((s.x * width) | 0, (s.y * height) | 0, cell, cell);
      }
    }
    ctx.fill();

    ctx.fillStyle = sHi;
    ctx.beginPath();
    for (let i = 1; i < sparks.length; i += 2) {
      const s = sparks[i];
      ctx.rect((s.x * width) | 0, (s.y * height) | 0, cell, cell);
    }
    ctx.fill();

    ctx.globalAlpha = 1;
  }

  /**
   * Variante CLI Terminal pixelada (Bienvenida / pantallas terminal):
   * - Matriz de píxeles más gruesos estilo retro CLI (sin líneas verticales).
   * - Onda Bayer 4x4 fósforo verde + cian en la base y sutil en el borde superior.
   * - Partículas píxel cuadradas flotando y subiendo en bucle continuo a 60 FPS.
   */
  private drawCli(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    surgeBlend: number,
    sparks: PixelSpark[],
    cfg: PixelArenaConfig,
    dt: number,
    quality: number,
  ): void {
    const cell = Math.max(4, cfg.cellSize);
    const gap = Math.max(3, cfg.gapSize) + (quality < 0.85 ? 2 : 0);
    const pitch = cell + gap;
    const cols = Math.ceil(width / pitch);
    const rows = Math.ceil(height / pitch);

    const primaryPal = cfg.activePalette.length ? cfg.activePalette : DEFAULT_ACTIVE_PALETTE;
    const secondaryPal = cfg.secondaryPalette.length ? cfg.secondaryPalette : DEFAULT_VIOLET_PALETTE;
    const palLen = Math.min(primaryPal.length, secondaryPal.length);

    const pMid = primaryPal[palLen >> 1] ?? '#22c55e';
    const pHi = primaryPal[primaryPal.length - 1] ?? '#4ade80';
    const sMid = secondaryPal[secondaryPal.length >> 1] ?? '#06b6d4';
    const sHi = secondaryPal[secondaryPal.length - 1] ?? '#22d3ee';

    this.ensureBuffers(cols, palLen);
    ctx.clearRect(0, 0, width, height);

    // Resplandor fósforo CLI suave en la base (sin rayas ni líneas)
    const floorGlow = ctx.createLinearGradient(0, height * 0.56, 0, height);
    floorGlow.addColorStop(0, this.rgba(pMid, 0));
    floorGlow.addColorStop(0.65, this.rgba(pMid, 0.08 + surgeBlend * 0.1));
    floorGlow.addColorStop(1, this.rgba(pHi, 0.2 + surgeBlend * 0.16));
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, 0, width, height);

    const sideOrb = ctx.createRadialGradient(
      width * (0.72 + Math.sin(time * 0.35) * 0.12),
      height * 0.86,
      16,
      width * 0.72,
      height * 0.86,
      width * 0.45,
    );
    sideOrb.addColorStop(0, this.rgba(sHi, 0.14));
    sideOrb.addColorStop(0.55, this.rgba(sMid, 0.06));
    sideOrb.addColorStop(1, this.rgba(sMid, 0));
    ctx.fillStyle = sideOrb;
    ctx.fillRect(0, 0, width, height);

    // Cuadrícula de píxeles tenues de fondo (textura CRT/CLI muy sutil)
    const dotStep = pitch * 2;
    ctx.fillStyle = 'rgba(74, 222, 128, 0.055)';
    ctx.beginPath();
    for (let y = 4; y < height; y += dotStep) {
      for (let x = 4; x < width; x += dotStep) {
        ctx.rect(x, y, 2, 2);
      }
    }
    ctx.fill();

    // Precalcula ondas digitales escalonadas por columna
    const invCols = 1 / Math.max(1, cols - 1);
    const invRows = 1 / Math.max(1, rows - 1);
    const bandHeight = Math.max(0.24, cfg.baseEnergy + surgeBlend * 0.12);

    for (let c = 0; c < cols; c++) {
      const xNorm = c * invCols;
      const wave =
        Math.sin(xNorm * 8.5 + time * 1.15) * 0.042 +
        Math.sin(xNorm * 19.0 - time * 1.65) * 0.024 +
        Math.cos(xNorm * 4.5 + time * 0.6) * 0.02;
      this.colWaveA[c] = Math.max(0.1, bandHeight + wave);
      this.colWaveB[c] = xNorm * 7.5 - time * 0.85;
    }

    // Onda Bayer 4x4 gruesa en la parte inferior
    const startRow = Math.max(0, Math.floor((1 - (bandHeight + 0.16)) * (rows - 1)));
    for (let r = startRow; r < rows; r++) {
      const yNorm = r * invRows;
      const fromBottom = 1 - yNorm;
      const bayerRow = BAYER_4X4[r & 3];
      const py = r * pitch;
      const ySecPhase = yNorm * 3.4;

      for (let c = 0; c < cols; c++) {
        const reach = this.colWaveA[c];
        const normalized = 1 - fromBottom / reach;
        if (normalized <= 0.02) continue;

        const intensity = Math.pow(normalized, 1.32);
        if (intensity > bayerRow[c & 3] * 0.0625) {
          const idx = Math.min(palLen - 1, (intensity * palLen) | 0);
          const useSec = Math.sin(this.colWaveB[c] + ySecPhase) > 0.34;
          const bucket = useSec ? this.secondaryBuckets[idx] : this.primaryBuckets[idx];
          bucket.push(c * pitch, py);
        }
      }
    }

    // Borde superior sutil con píxeles dispersos estilo terminal
    const topRows = Math.min(rows, Math.max(4, Math.floor(rows * 0.1)));
    for (let r = 0; r < topRows; r++) {
      const fromTop = r / Math.max(1, topRows);
      const bayerRow = BAYER_4X4[r & 3];
      const py = r * pitch;
      for (let c = 0; c < cols; c++) {
        const pulse = (Math.sin(this.colWaveB[c] * 0.8 + time * 0.6) + 1) * 0.5;
        const intensity = (1 - fromTop) * 0.42 * (0.45 + pulse * 0.55);
        if (intensity > bayerRow[c & 3] * 0.0625 + 0.08) {
          const idx = Math.min(palLen - 1, Math.max(0, (intensity * palLen) | 0));
          this.primaryBuckets[idx].push(c * pitch, py);
        }
      }
    }

    this.flushBuckets(ctx, this.primaryBuckets, primaryPal, cell, 0.72);
    this.flushBuckets(ctx, this.secondaryBuckets, secondaryPal, cell, 0.62);

    // Partículas cuadradas estilo CLI subiendo continuamente desde la base
    const sparkStep = 0.65 * cfg.speed * dt;
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = pHi;
    ctx.beginPath();
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.y -= s.speed * sparkStep;
      if (s.y < -0.02) {
        s.y = 1.02;
        s.x = Math.random();
      }
      if (i % 3 !== 0) {
        // Alineado a la rejilla de píxeles para look auténtico CLI
        const gx = Math.floor((s.x * width) / pitch) * pitch;
        const gy = Math.floor((s.y * height) / pitch) * pitch;
        ctx.rect(gx, gy, cell, cell);
      }
    }
    ctx.fill();

    ctx.fillStyle = sHi;
    ctx.beginPath();
    for (let i = 0; i < sparks.length; i += 3) {
      const s = sparks[i];
      const gx = Math.floor((s.x * width) / pitch) * pitch;
      const gy = Math.floor((s.y * height) / pitch) * pitch;
      ctx.rect(gx, gy, cell, cell);
    }
    ctx.fill();

    ctx.globalAlpha = 1;
  }
}
