import { Injectable } from '@angular/core';
import { PIXEL_FONT_5X7 } from '@components/pixel-display/const/pixel-display.const';
import { ASCII_DENSITY_RAMP } from '../const/ascii-stage.const';
import {
  AsciiConcreteScene,
  Text3dSurfacePoint,
} from '../interface/ascii-stage.interface';

/**
 * Motor procedural 3D -> ASCII con z-buffer reutilizable (cero GC por frame).
 * Renderiza esculturas 3D sombreadas con la rampa clásica ` .',:;clodxkO0KXNWM`.
 */
@Injectable({ providedIn: 'root' })
export class AsciiStageService {
  private zBuf = new Float32Array(0);
  private lBuf = new Float32Array(0);
  private outRows: string[] = [];

  // Caché por texto de geometría 3D extruida (soporta múltiples bloques simultáneos sin recalcular)
  private readonly textCache = new Map<
    string,
    { points: Text3dSurfacePoint[]; totalWidth: number; letterCount: number }
  >();

  /**
   * Renderiza una palabra o frase donde CADA LETRA es un volumen 3D extruido
   * con iluminación direccional y animación lenta independiente en bucle.
   */
  renderText3d(
    rawText: string,
    cols: number,
    rows: number,
    t: number,
  ): string {
    const clean = (rawText || 'BIENVENIDA')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    let cached = this.textCache.get(clean);
    if (!cached) {
      cached = this.buildText3dCache(clean);
      this.textCache.set(clean, cached);
    }

    const size = cols * rows;
    if (this.zBuf.length < size) {
      this.zBuf = new Float32Array(size);
      this.lBuf = new Float32Array(size);
    }
    this.zBuf.fill(-1e9, 0, size);
    this.lBuf.fill(-1, 0, size);

    const points = cached.points;
    const totalW = cached.totalWidth;

    // Luz suave que barre lentamente la palabra para resaltar el volumen 3D
    const lightAngle = t * 0.42;
    const lxDir = Math.sin(lightAngle) * 0.55;
    const lyDir = 0.42;
    const lzDir = -0.82;
    const lLen = Math.hypot(lxDir, lyDir, lzDir) || 1;
    const Lx = lxDir / lLen;
    const Ly = lyDir / lLen;
    const Lz = lzDir / lLen;

    // Escala ortográfica + perspectiva sutil ajustada al ancho de la palabra
    const marginCols = 4;
    const usableCols = Math.max(20, cols - marginCols * 2);
    const scaleX = usableCols / Math.max(1, totalW);
    // Los caracteres monospace son ~2x más altos que anchos
    const scaleY = Math.min((rows - 4) / 8.2, scaleX * 0.56);
    const camZ = 18;
    const cx = cols * 0.5;
    const cy = rows * 0.5;

    // Precalcula transformación 3D lenta por cada letra (desfase suave en ola)
    const letterCount = clean.length;
    const cosYArr = new Float32Array(letterCount);
    const sinYArr = new Float32Array(letterCount);
    const cosXArr = new Float32Array(letterCount);
    const sinXArr = new Float32Array(letterCount);
    const bobYArr = new Float32Array(letterCount);

    for (let i = 0; i < letterCount; i++) {
      const phase = i * 0.46;
      // Giro 3D lento y legible (±34° en Y, ±14° en X) + levitación sutil
      const yaw = Math.sin(t * 0.62 - phase) * 0.6;
      const pitch = Math.cos(t * 0.44 - phase * 0.85) * 0.24;
      cosYArr[i] = Math.cos(yaw);
      sinYArr[i] = Math.sin(yaw);
      cosXArr[i] = Math.cos(pitch);
      sinXArr[i] = Math.sin(pitch);
      bobYArr[i] = Math.sin(t * 0.72 - phase) * 0.36;
    }

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const li = p.letterIndex;
      const cY = cosYArr[li];
      const sY = sinYArr[li];
      const cX = cosXArr[li];
      const sX = sinXArr[li];

      // Rotación local 3D de la letra en Y luego X
      const rx1 = p.lx * cY + p.lz * sY;
      const rz1 = -p.lx * sY + p.lz * cY;
      const ry2 = p.ly * cX - rz1 * sX;
      const rz2 = p.ly * sX + rz1 * cX;

      // Rotación de la normal para sombreado 3D realista
      const rnx1 = p.nx * cY + p.nz * sY;
      const rnz1 = -p.nx * sY + p.nz * cY;
      const rny2 = p.ny * cX - rnz1 * sX;
      const rnz2 = p.ny * sX + rnz1 * cX;

      const worldX = p.centerX + rx1;
      const worldY = ry2 + bobYArr[li];
      const zCam = camZ + rz2;
      const persp = camZ / zCam;

      const px = cx + worldX * scaleX * persp;
      const py = cy + worldY * scaleY * persp;

      const ndotl = rnx1 * Lx + rny2 * Ly + rnz2 * Lz;
      const baseLum = p.isFront ? 0.38 : 0.16;
      const lum = Math.max(0.12, Math.min(1, baseLum + Math.max(0, ndotl) * 0.72));

      this.plot(cols, rows, px, py, 1 / zCam, lum);
    }

    return this.buffersToAscii(cols, rows);
  }

  private buildText3dCache(
    text: string,
  ): { points: Text3dSurfacePoint[]; totalWidth: number; letterCount: number } {
    const pts: Text3dSurfacePoint[] = [];

    const letterGap = 1.6;
    const widths: number[] = [];
    let totalW = 0;

    for (let i = 0; i < text.length; i++) {
      const mat = PIXEL_FONT_5X7[text[i]] ?? PIXEL_FONT_5X7[' '];
      const w = mat[0]?.length ?? 3;
      widths.push(w);
      totalW += w + (i < text.length - 1 ? letterGap : 0);
    }

    let cursorX = -totalW * 0.5;
    const depth = 1.75; // Profundidad 3D extruida de cada letra
    const halfD = depth * 0.5;

    for (let li = 0; li < text.length; li++) {
      const mat = PIXEL_FONT_5X7[text[li]] ?? PIXEL_FONT_5X7[' '];
      const gw = widths[li];
      const gh = mat.length;
      const centerX = cursorX + gw * 0.5;

      const isFilled = (r: number, c: number): boolean =>
        r >= 0 && r < gh && c >= 0 && c < gw && mat[r][c] === '1';

      for (let r = 0; r < gh; r++) {
        for (let c = 0; c < gw; c++) {
          if (!isFilled(r, c)) continue;

          const bx = c - gw * 0.5 + 0.5;
          const by = r - gh * 0.5 + 0.5;

          // Cara frontal y trasera (muestreo denso 3x3 por voxel para silueta nítida)
          for (let su = -0.34; su <= 0.35; su += 0.34) {
            for (let sv = -0.34; sv <= 0.35; sv += 0.34) {
              pts.push({
                lx: bx + su,
                ly: by + sv,
                lz: -halfD,
                nx: 0,
                ny: 0,
                nz: -1,
                letterIndex: li,
                centerX,
                isFront: true,
              });
              pts.push({
                lx: bx + su,
                ly: by + sv,
                lz: halfD,
                nx: 0,
                ny: 0,
                nz: 1,
                letterIndex: li,
                centerX,
                isFront: false,
              });
            }
          }

          // Paredes laterales extruidas solo en bordes expuestos (da el relieve 3D real)
          const leftOpen = !isFilled(r, c - 1);
          const rightOpen = !isFilled(r, c + 1);
          const topOpen = !isFilled(r - 1, c);
          const botOpen = !isFilled(r + 1, c);

          for (let sz = -halfD + 0.22; sz <= halfD - 0.15; sz += 0.28) {
            for (let s = -0.32; s <= 0.33; s += 0.32) {
              if (leftOpen) {
                pts.push({
                  lx: bx - 0.48,
                  ly: by + s,
                  lz: sz,
                  nx: -1,
                  ny: 0,
                  nz: 0,
                  letterIndex: li,
                  centerX,
                  isFront: false,
                });
              }
              if (rightOpen) {
                pts.push({
                  lx: bx + 0.48,
                  ly: by + s,
                  lz: sz,
                  nx: 1,
                  ny: 0,
                  nz: 0,
                  letterIndex: li,
                  centerX,
                  isFront: false,
                });
              }
              if (topOpen) {
                pts.push({
                  lx: bx + s,
                  ly: by - 0.48,
                  lz: sz,
                  nx: 0,
                  ny: -1,
                  nz: 0,
                  letterIndex: li,
                  centerX,
                  isFront: false,
                });
              }
              if (botOpen) {
                pts.push({
                  lx: bx + s,
                  ly: by + 0.48,
                  lz: sz,
                  nx: 0,
                  ny: 1,
                  nz: 0,
                  letterIndex: li,
                  centerX,
                  isFront: false,
                });
              }
            }
          }
        }
      }

      cursorX += gw + letterGap;
    }

    return {
      points: pts,
      totalWidth: Math.max(1, totalW),
      letterCount: Math.max(1, text.length),
    };
  }

  private buffersToAscii(cols: number, rows: number): string {
    const ramp = ASCII_DENSITY_RAMP;
    const maxIdx = ramp.length - 1;
    this.outRows.length = rows;

    for (let y = 0; y < rows; y++) {
      let line = '';
      const rowOffset = y * cols;
      for (let x = 0; x < cols; x++) {
        const lum = this.lBuf[rowOffset + x];
        if (lum < 0) {
          line += ' ';
        } else {
          const idx = Math.max(1, Math.min(maxIdx, Math.floor(lum * maxIdx)));
          line += ramp[idx];
        }
      }
      this.outRows[y] = line;
    }

    return this.outRows.join('\n');
  }

  renderFrame(
    scene: AsciiConcreteScene,
    cols: number,
    rows: number,
    t: number,
  ): string {
    const size = cols * rows;
    if (this.zBuf.length < size) {
      this.zBuf = new Float32Array(size);
      this.lBuf = new Float32Array(size);
    }
    this.zBuf.fill(-1e9, 0, size);
    this.lBuf.fill(-1, 0, size);

    switch (scene) {
      case 'torus':
        this.drawTorus(cols, rows, t);
        break;
      case 'atom':
        this.drawUniversityAtom(cols, rows, t);
        break;
      case 'cube':
        this.drawCodeCube(cols, rows, t);
        break;
      case 'helix':
        this.drawRagHelix(cols, rows, t);
        break;
    }

    return this.buffersToAscii(cols, rows);
  }

  private plot(
    cols: number,
    rows: number,
    px: number,
    py: number,
    invZ: number,
    lum: number,
  ): void {
    const ix = px | 0;
    const iy = py | 0;
    if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) return;
    const idx = iy * cols + ix;
    if (invZ > this.zBuf[idx]) {
      this.zBuf[idx] = invZ;
      this.lBuf[idx] = Math.max(0.06, Math.min(1, lum));
    }
  }

  /** 1. Toroide 3D sombreado (clásico icónico de terminal dev). */
  private drawTorus(cols: number, rows: number, t: number): void {
    const A = t * 1.05;
    const B = t * 0.62;
    const cosA = Math.cos(A);
    const sinA = Math.sin(A);
    const cosB = Math.cos(B);
    const sinB = Math.sin(B);

    const R1 = 0.92;
    const R2 = 2.05;
    const K2 = 5.4;
    const K1x = cols * 0.62;
    const K1y = rows * 0.72;
    const cx = cols * 0.5;
    const cy = rows * 0.5;

    for (let theta = 0; theta < 6.283; theta += 0.11) {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      for (let phi = 0; phi < 6.283; phi += 0.045) {
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        const circleX = R2 + R1 * cosT;
        const circleY = R1 * sinT;

        const x = circleX * (cosB * cosP + sinA * sinB * sinP) - circleY * cosA * sinB;
        const y = circleX * (sinB * cosP - sinA * cosB * sinP) + circleY * cosA * cosB;
        const z = K2 + cosA * circleX * sinP + circleY * sinA;
        const ooz = 1 / z;

        const xp = cx + K1x * ooz * x;
        const yp = cy - K1y * ooz * y;

        const L =
          cosP * cosT * sinB -
          cosA * cosT * sinP -
          sinA * sinT +
          cosB * (cosA * sinT - cosT * sinA * sinP);

        const lum = Math.max(0.12, (L + 0.85) / 1.9);
        this.plot(cols, rows, xp, yp, ooz, lum);
      }
    }
  }

  /** 2. Átomo Universitario 3D (núcleo sólido + 3 órbitas inclinadas + electrones). */
  private drawUniversityAtom(cols: number, rows: number, t: number): void {
    const cx = cols * 0.5;
    const cy = rows * 0.5;
    const K2 = 5.8;
    const K1x = cols * 0.68;
    const K1y = rows * 0.78;
    const rotY = t * 0.85;
    const rotX = 0.42 + Math.sin(t * 0.45) * 0.18;
    const cyR = Math.cos(rotY);
    const syR = Math.sin(rotY);
    const cxR = Math.cos(rotX);
    const sxR = Math.sin(rotX);

    const projectPoint = (x0: number, y0: number, z0: number, lum: number) => {
      const x1 = x0 * cyR + z0 * syR;
      const z1 = -x0 * syR + z0 * cyR;
      const y2 = y0 * cxR - z1 * sxR;
      const z2 = y0 * sxR + z1 * cxR + K2;
      const ooz = 1 / z2;
      this.plot(cols, rows, cx + K1x * ooz * x1, cy - K1y * ooz * y2, ooz, lum);
    };

    // Núcleo esférico central
    const rCore = 0.62;
    for (let u = 0; u < 3.1416; u += 0.16) {
      const sinU = Math.sin(u);
      const cosU = Math.cos(u);
      for (let v = 0; v < 6.283; v += 0.18) {
        const x = rCore * sinU * Math.cos(v);
        const y = rCore * cosU;
        const z = rCore * sinU * Math.sin(v);
        const lum = 0.35 + Math.max(0, (x * 0.5 + y * 0.6 + z * 0.6) / rCore) * 0.65;
        projectPoint(x, y, z, lum);
      }
    }

    // 3 anillos orbitales en 3D
    const tilts = [
      { rx: 0.95, rz: 0.2 },
      { rx: 0.95, rz: 2.29 },
      { rx: 0.95, rz: 4.38 },
    ];
    const R = 2.25;

    for (let ring = 0; ring < tilts.length; ring++) {
      const { rx, rz } = tilts[ring];
      const crx = Math.cos(rx);
      const srx = Math.sin(rx);
      const crz = Math.cos(rz);
      const srz = Math.sin(rz);

      for (let a = 0; a < 6.283; a += 0.055) {
        const bx = R * Math.cos(a);
        const by = R * Math.sin(a);
        // Rotar X luego Z
        const y1 = by * crx;
        const z1 = by * srx;
        const x2 = bx * crz - y1 * srz;
        const y2 = bx * srz + y1 * crz;
        const pulse = 0.35 + 0.45 * ((Math.sin(a * 2 - t * 3 + ring * 2) + 1) * 0.5);
        projectPoint(x2, y2, z1, pulse);
      }

      // Electrón brillante orbitando cada anillo
      const eAng = t * (2.1 + ring * 0.35) + ring * 2.1;
      const ex = R * Math.cos(eAng);
      const ey = R * Math.sin(eAng);
      const ey1 = ey * crx;
      const ez1 = ey * srx;
      const ex2 = ex * crz - ey1 * srz;
      const ey2 = ex * srz + ey1 * crz;
      for (let du = -0.18; du <= 0.18; du += 0.09) {
        for (let dv = -0.18; dv <= 0.18; dv += 0.09) {
          projectPoint(ex2 + du, ey2 + dv, ez1, 1.0);
        }
      }
    }
  }

  /** 3. Cubo de Código 3D sombreado rotando suavemente. */
  private drawCodeCube(cols: number, rows: number, t: number): void {
    const cx = cols * 0.5;
    const cy = rows * 0.5;
    const K2 = 5.6;
    const K1x = cols * 0.68;
    const K1y = rows * 0.78;

    const A = t * 0.85;
    const B = t * 0.64;
    const C = t * 0.32;
    const cA = Math.cos(A), sA = Math.sin(A);
    const cB = Math.cos(B), sB = Math.sin(B);
    const cC = Math.cos(C), sC = Math.sin(C);

    const half = 1.48;
    const step = 0.13;

    const drawSurface = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      // Rotación 3D
      const rx1 = x * cB * cC + y * (sA * sB * cC - cA * sC) + z * (cA * sB * cC + sA * sC);
      const ry1 = x * cB * sC + y * (sA * sB * sC + cA * cC) + z * (cA * sB * sC - sA * cC);
      const rz1 = -x * sB + y * sA * cB + z * cA * cB;

      const rnx = nx * cB * cC + ny * (sA * sB * cC - cA * sC) + nz * (cA * sB * cC + sA * sC);
      const rny = nx * cB * sC + ny * (sA * sB * sC + cA * cC) + nz * (cA * sB * sC - sA * cC);
      const rnz = -nx * sB + ny * sA * cB + nz * cA * cB;

      const zCam = rz1 + K2;
      const ooz = 1 / zCam;

      // Iluminación direccional + realce de aristas estilo wireframe técnico
      const edge =
        (Math.abs(Math.abs(x) - half) < 0.14 ? 1 : 0) +
        (Math.abs(Math.abs(y) - half) < 0.14 ? 1 : 0) +
        (Math.abs(Math.abs(z) - half) < 0.14 ? 1 : 0);

      const dot = rnx * 0.42 + rny * 0.58 - rnz * 0.7;
      const lum = edge >= 2 ? 0.96 : Math.max(0.14, (dot + 0.85) / 1.75);
      this.plot(cols, rows, cx + K1x * ooz * rx1, cy - K1y * ooz * ry1, ooz, lum);
    };

    for (let u = -half; u <= half; u += step) {
      for (let v = -half; v <= half; v += step) {
        drawSurface(u, v, -half, 0, 0, -1);
        drawSurface(u, v, half, 0, 0, 1);
        drawSurface(-half, u, v, -1, 0, 0);
        drawSurface(half, u, v, 1, 0, 0);
        drawSurface(u, -half, v, 0, -1, 0);
        drawSurface(u, half, v, 0, 1, 0);
      }
    }
  }

  /** 4. Doble Hélice 3D de conocimiento & RAG IA. */
  private drawRagHelix(cols: number, rows: number, t: number): void {
    const cx = cols * 0.5;
    const cy = rows * 0.5;
    const K2 = 5.4;
    const K1x = cols * 0.65;
    const K1y = rows * 0.72;
    const radius = 1.45;

    for (let y = -2.35; y <= 2.35; y += 0.085) {
      const ang = y * 1.55 + t * 1.85;
      const x1 = radius * Math.cos(ang);
      const z1 = radius * Math.sin(ang);
      const x2 = -x1;
      const z2 = -z1;

      // Dos hebras principales con grosor volumétrico
      for (let d = -0.14; d <= 0.14; d += 0.07) {
        const ooz1 = 1 / (z1 + K2);
        const lum1 = Math.max(0.18, (z1 / radius + 1.15) * 0.48);
        this.plot(cols, rows, cx + K1x * ooz1 * (x1 + d), cy - K1y * ooz1 * y, ooz1, lum1);

        const ooz2 = 1 / (z2 + K2);
        const lum2 = Math.max(0.18, (z2 / radius + 1.15) * 0.48);
        this.plot(cols, rows, cx + K1x * ooz2 * (x2 + d), cy - K1y * ooz2 * y, ooz2, lum2);
      }

      // Peldaños de conexión entre hebras cada cierto paso
      const rungPhase = Math.abs(((y + 2.4) * 3.2) % 1);
      if (rungPhase < 0.14) {
        for (let k = -0.88; k <= 0.88; k += 0.11) {
          const rx = x1 * k;
          const rz = z1 * k;
          const oozR = 1 / (rz + K2);
          const lumR = Math.max(0.16, (rz / radius + 1.0) * 0.36);
          this.plot(cols, rows, cx + K1x * oozR * rx, cy - K1y * oozR * y, oozR, lumR);
        }
      }
    }
  }
}
