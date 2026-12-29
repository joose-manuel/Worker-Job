import { Injectable } from '@angular/core';
import {
  PIXEL_FONT_5X7,
  PIXEL_SHAPE_CYCLE,
} from '../const/pixel-display.const';
import {
  PixelCell,
  PixelGlyphStyle,
  PixelShape,
} from '../interface/pixel-display.interface';

@Injectable({ providedIn: 'root' })
export class PixelDisplayService {
  /** Construye una matriz de celdas bitmap (soporta múltiples líneas separadas por `\n` o `|`). */
  buildGlyphs(
    rawText: string,
    variant: PixelGlyphStyle,
    scatter = false,
  ): { cells: PixelCell[]; width: number; height: number; charCount: number } {
    const normalized = (rawText || 'NEXO')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    const lines = normalized
      .split(/\n|\|/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const safeLines = lines.length > 0 ? lines : ['NEXO'];
    const lineHeight = 7;
    const lineGap = 2;

    // Medimos el ancho de cada línea para centrar todas las filas simétricamente
    const lineWidths = safeLines.map((line) => {
      let w = 0;
      for (let i = 0; i < line.length; i++) {
        const matrix = PIXEL_FONT_5X7[line[i]] ?? PIXEL_FONT_5X7[' '];
        w += (matrix[0]?.length ?? 3) + (i < line.length - 1 ? 1 : 0);
      }
      return Math.max(1, w);
    });

    const maxWidth = Math.max(...lineWidths);
    const cells: PixelCell[] = [];
    let globalCharIdx = 0;

    safeLines.forEach((line, lineIdx) => {
      const startX = Math.floor((maxWidth - lineWidths[lineIdx]) / 2);
      const startY = lineIdx * (lineHeight + lineGap);
      let cursorX = startX;

      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        const matrix = PIXEL_FONT_5X7[ch] ?? PIXEL_FONT_5X7[' '];
        const glyphW = matrix[0]?.length ?? 3;
        const shape: PixelShape =
          variant === 'mixed'
            ? PIXEL_SHAPE_CYCLE[globalCharIdx % PIXEL_SHAPE_CYCLE.length]
            : variant;
        const isAccentGlyph =
          ch === '/' || ch === '<' || ch === '>' || ch === '{' || ch === '}';

        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] === '1') {
              cells.push({
                x: cursorX + c,
                y: startY + r,
                charIndex: globalCharIdx,
                lineIndex: lineIdx,
                shape,
                accent: isAccentGlyph,
              });
            }
          }
        }

        if (scatter && ch !== ' ' && globalCharIdx % 2 === 1) {
          cells.push({
            x: cursorX + glyphW,
            y: startY + (globalCharIdx % 4 === 1 ? 1 : 6),
            charIndex: globalCharIdx,
            lineIndex: lineIdx,
            shape: 'square',
            accent: true,
          });
        }

        cursorX += glyphW + 1;
        if (ch !== ' ') {
          globalCharIdx++;
        }
      }
    });

    const totalHeight =
      safeLines.length * lineHeight + Math.max(0, safeLines.length - 1) * lineGap;

    return {
      cells,
      width: maxWidth,
      height: totalHeight,
      charCount: Math.max(1, globalCharIdx),
    };
  }
}
