import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb, RGB } from 'pdf-lib';
import type {
  DocBorderSpec,
  DocRichParagraph,
  DocTableBlock,
  DocTableCell,
  DocTableRow,
  DocTextRun,
  DocumentModel,
} from '../documents/model/DocumentModel';

const MM_TO_PT = 2.83464567;

function hexToRgb(hex: string | undefined, fallback: RGB = rgb(0, 0, 0)): RGB {
  if (!hex) return fallback;
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/**
 * Normalizes text for WinAnsi StandardFonts while preserving Portuguese diacritics,
 * bullets (•), dashes (–, —), and replacing special vector symbols via inline markers.
 */
function sanitizeWinAnsiKeepMarkers(raw: string): string {
  if (!raw) return '';
  const normalized = String(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/⬇️|⬇/g, '__ICON_DOWN__')
    .replace(/★|⭐/g, '__ICON_STAR__');

  let out = '';
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const code = normalized.charCodeAt(i);
    if (
      ch === '\n' ||
      ch === '•' ||
      ch === '–' ||
      ch === '—' ||
      ch === '·' ||
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff)
    ) {
      out += ch;
    }
  }
  return out;
}

function decodeBase64DataUri(dataUri: string): Uint8Array | null {
  const idx = dataUri.indexOf(',');
  const b64 = (idx >= 0 ? dataUri.slice(idx + 1) : dataUri).trim();
  if (!b64) return null;
  try {
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    }
  } catch {
    return null;
  }
  return null;
}

interface FontBundle {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

function pickFont(fonts: FontBundle, bold?: boolean, italic?: boolean): PDFFont {
  if (bold && italic) return fonts.boldItalic;
  if (bold) return fonts.bold;
  if (italic) return fonts.italic;
  return fonts.regular;
}

interface StyledToken {
  text: string;
  kind: 'text' | 'space' | 'star' | 'arrow';
  font: PDFFont;
  fontSize: number;
  color: RGB;
  shadingColor?: RGB;
  borderColor?: RGB;
  width: number;
}

interface WrappedRichLine {
  tokens: StyledToken[];
  width: number;
  maxFontSize: number;
  lineHeight: number;
}

interface MeasuredParagraph {
  paragraph: DocRichParagraph;
  lines: WrappedRichLine[];
  heightPt: number;
  spaceBeforePt: number;
  spaceAfterPt: number;
  indentLeftPt: number;
  firstLineIndentPt: number;
  shadingColor?: RGB;
  borderLeftColor?: RGB;
  borderLeftSize?: number;
  borderBottomColor?: RGB;
  borderBottomSize?: number;
}

function tokenizeRuns(
  runs: DocTextRun[],
  fonts: FontBundle,
  fallbackSizePt: number,
  fallbackColor: RGB
): StyledToken[] {
  const tokens: StyledToken[] = [];

  for (const run of runs) {
    const safe = sanitizeWinAnsiKeepMarkers(run.text || '');
    if (!safe) continue;
    const fontSize = run.fontSizePt || fallbackSizePt;
    const font = pickFont(fonts, run.bold, run.italic);
    const color = run.colorHex ? hexToRgb(run.colorHex, fallbackColor) : fallbackColor;
    const shadingColor = run.shadingHex ? hexToRgb(run.shadingHex) : undefined;
    const borderColor = run.borderHex ? hexToRgb(run.borderHex) : undefined;

    const iconParts = safe.split(/(__ICON_STAR__|__ICON_DOWN__)/g);
    for (const part of iconParts) {
      if (!part) continue;
      if (part === '__ICON_STAR__') {
        tokens.push({
          text: '',
          kind: 'star',
          font,
          fontSize,
          color,
          shadingColor,
          borderColor,
          width: fontSize * 0.9,
        });
        continue;
      }
      if (part === '__ICON_DOWN__') {
        tokens.push({
          text: '',
          kind: 'arrow',
          font,
          fontSize,
          color,
          shadingColor,
          borderColor,
          width: fontSize * 1.05,
        });
        continue;
      }
      const chunks = part.split(/(\s+)/);
      for (const ch of chunks) {
        if (!ch) continue;
        if (/^\s+$/.test(ch)) {
          tokens.push({
            text: ' ',
            kind: 'space',
            font,
            fontSize,
            color,
            shadingColor,
            borderColor,
            width: font.widthOfTextAtSize(' ', fontSize),
          });
        } else {
          tokens.push({
            text: ch,
            kind: 'text',
            font,
            fontSize,
            color,
            shadingColor,
            borderColor,
            width: font.widthOfTextAtSize(ch, fontSize),
          });
        }
      }
    }
  }

  return tokens;
}

function splitLongToken(tok: StyledToken, maxWidth: number): StyledToken[] {
  if (tok.kind !== 'text' || tok.width <= maxWidth) return [tok];
  const parts: StyledToken[] = [];
  let buf = '';
  for (let i = 0; i < tok.text.length; i++) {
    const ch = tok.text[i];
    const cand = buf + ch;
    if (tok.font.widthOfTextAtSize(cand, tok.fontSize) <= maxWidth) {
      buf = cand;
    } else {
      if (buf) {
        parts.push({ ...tok, text: buf, width: tok.font.widthOfTextAtSize(buf, tok.fontSize) });
      }
      buf = ch;
    }
  }
  if (buf) {
    parts.push({ ...tok, text: buf, width: tok.font.widthOfTextAtSize(buf, tok.fontSize) });
  }
  return parts;
}

function wrapParagraph(
  p: DocRichParagraph,
  maxWidth: number,
  fonts: FontBundle,
  fallbackSizePt: number,
  fallbackColor: RGB
): MeasuredParagraph {
  const indentLeftPt = p.indentLeftPt || 0;
  const firstLineIndentPt = p.firstLineIndentPt || 0;
  const lineSpacingMult = p.lineSpacing || 1.18;
  const spaceBeforePt = p.spaceBeforePt || 0;
  const spaceAfterPt = p.spaceAfterPt ?? 2;

  const rawTokens = tokenizeRuns(p.runs, fonts, fallbackSizePt, fallbackColor);
  const lines: WrappedRichLine[] = [];
  let curTokens: StyledToken[] = [];
  let curWidth = 0;

  const effectiveWidth = () =>
    Math.max(
      18,
      maxWidth - indentLeftPt - (lines.length === 0 ? firstLineIndentPt : 0) - (p.borderLeft ? 5 : 0)
    );

  const flushLine = () => {
    while (curTokens.length > 0 && curTokens[curTokens.length - 1].kind === 'space') {
      const removed = curTokens.pop()!;
      curWidth -= removed.width;
    }
    const maxFontSize =
      curTokens.length > 0 ? Math.max(...curTokens.map((t) => t.fontSize)) : fallbackSizePt;
    lines.push({
      tokens: curTokens,
      width: Math.max(0, curWidth),
      maxFontSize,
      lineHeight: maxFontSize * lineSpacingMult,
    });
    curTokens = [];
    curWidth = 0;
  };

  for (const tok of rawTokens) {
    const avail = effectiveWidth();
    if (tok.kind === 'space' && curTokens.length === 0) continue;

    if (curWidth + tok.width <= avail) {
      curTokens.push(tok);
      curWidth += tok.width;
      continue;
    }

    if (tok.kind === 'space') {
      flushLine();
      continue;
    }

    if (curTokens.length > 0) {
      flushLine();
    }

    const pieces = splitLongToken(tok, effectiveWidth());
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      if (curWidth + piece.width > effectiveWidth() && curTokens.length > 0) {
        flushLine();
      }
      curTokens.push(piece);
      curWidth += piece.width;
    }
  }

  if (curTokens.length > 0 || lines.length === 0) {
    flushLine();
  }

  const linesHeight = lines.reduce((sum, l) => sum + l.lineHeight, 0);
  const padTopBottom = p.shadingHex ? 3 : 0;

  return {
    paragraph: p,
    lines,
    heightPt: spaceBeforePt + linesHeight + padTopBottom + spaceAfterPt,
    spaceBeforePt,
    spaceAfterPt,
    indentLeftPt,
    firstLineIndentPt,
    shadingColor: p.shadingHex ? hexToRgb(p.shadingHex) : undefined,
    borderLeftColor: p.borderLeft ? hexToRgb(p.borderLeft.colorHex) : undefined,
    borderLeftSize: p.borderLeft?.sizePt,
    borderBottomColor: p.borderBottom ? hexToRgb(p.borderBottom.colorHex) : undefined,
    borderBottomSize: p.borderBottom?.sizePt,
  };
}

function drawMiniStar(page: PDFPage, cx: number, cy: number, radius: number, color: RGB): void {
  // Draw crisp 5-point star approximation using radiating triangles/lines
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    pts.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
  }
  const path = pts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(' ') + ' Z';
  // pdf-lib drawSvgPath uses top-down relative coords, so shift with y inverted via negative offset
  const svgPts = pts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${(pt.x - cx).toFixed(2)} ${(-(pt.y - cy)).toFixed(2)}`)
    .join(' ') + ' Z';
  void path;
  page.drawSvgPath(svgPts, { x: cx, y: cy, color });
}

function drawDownArrowBadge(page: PDFPage, x: number, y: number, size: number): void {
  const boxBg = hexToRgb('#2563EB');
  page.drawRectangle({ x, y, width: size, height: size, color: boxBg });
  const cx = x + size / 2;
  const topY = y + size * 0.78;
  const botY = y + size * 0.24;
  const white = rgb(1, 1, 1);
  page.drawLine({
    start: { x: cx, y: topY },
    end: { x: cx, y: botY + size * 0.14 },
    thickness: Math.max(0.8, size * 0.14),
    color: white,
  });
  const head = size * 0.24;
  page.drawLine({
    start: { x: cx - head, y: botY + head },
    end: { x: cx, y: botY },
    thickness: Math.max(0.8, size * 0.13),
    color: white,
  });
  page.drawLine({
    start: { x: cx + head, y: botY + head },
    end: { x: cx, y: botY },
    thickness: Math.max(0.8, size * 0.13),
    color: white,
  });
}

function drawBorderLine(
  page: PDFPage,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  spec: DocBorderSpec | undefined
): void {
  if (!spec || spec.style === 'none') return;
  const color = hexToRgb(spec.colorHex, rgb(0, 0, 0));
  const thickness = spec.sizePt ?? 0.75;
  page.drawLine({
    start: { x: x1, y: y1 },
    end: { x: x2, y: y2 },
    thickness,
    color,
    dashArray: spec.style === 'dashed' ? [3, 2.5] : undefined,
  });
}

function cellToParagraphSpecs(cell: DocTableCell, model: DocumentModel): DocRichParagraph[] {
  if (cell.paragraphs && cell.paragraphs.length > 0) {
    return cell.paragraphs;
  }
  const baseSize = cell.fontSizePt || model.styles.baseFontSizePt;
  const text = cell.text ?? '';
  if (!text && !cell.image) return [];
  const lines = text.split('\n');
  return lines.map((line) => ({
    runs: [
      {
        text: line,
        bold: cell.bold,
        italic: cell.italic,
        colorHex: cell.textColorHex || '#000000',
        fontSizePt: baseSize,
      },
    ],
    align: cell.align || 'left',
    spaceAfterPt: 1.5,
    lineSpacing: 1.15,
  }));
}

function drawMeasuredParagraph(
  page: PDFPage,
  mp: MeasuredParagraph,
  cellX: number,
  startY: number,
  cellW: number,
  padLeft: number,
  padRight: number
): number {
  let cursorY = startY - mp.spaceBeforePt;
  const boxX = cellX + padLeft + mp.indentLeftPt;
  const boxW = Math.max(12, cellW - padLeft - padRight - mp.indentLeftPt);
  const totalLinesH = mp.lines.reduce((s, l) => s + l.lineHeight, 0);
  const shadePad = mp.shadingColor ? 1.5 : 0;

  if (mp.shadingColor) {
    page.drawRectangle({
      x: boxX - (mp.borderLeftColor ? 3 : 1),
      y: cursorY - totalLinesH - shadePad * 2,
      width: boxW + (mp.borderLeftColor ? 4 : 2),
      height: totalLinesH + shadePad * 2,
      color: mp.shadingColor,
    });
  }

  if (mp.borderLeftColor) {
    page.drawLine({
      start: { x: boxX - 3, y: cursorY },
      end: { x: boxX - 3, y: cursorY - totalLinesH - shadePad * 2 },
      thickness: mp.borderLeftSize || 2.5,
      color: mp.borderLeftColor,
    });
  }

  cursorY -= shadePad;
  const textStartOffset = mp.borderLeftColor ? 2 : 0;

  mp.lines.forEach((line, lineIdx) => {
    const baselineY = cursorY - line.maxFontSize * 0.85;
    const extraIndent = lineIdx === 0 ? mp.firstLineIndentPt : 0;
    const availW = boxW - textStartOffset - extraIndent;

    let drawX = boxX + textStartOffset + extraIndent;
    if (mp.paragraph.align === 'center') {
      drawX += Math.max(0, (availW - line.width) / 2);
    } else if (mp.paragraph.align === 'right') {
      drawX += Math.max(0, availW - line.width);
    }

    // Draw run shading pills (e.g., ★ SARESP badge)
    let pillCursor = drawX;
    let i = 0;
    while (i < line.tokens.length) {
      const tok = line.tokens[i];
      if (tok.shadingColor) {
        let pillEnd = pillCursor;
        const bg = tok.shadingColor;
        const bc = tok.borderColor;
        const fs = tok.fontSize;
        while (i < line.tokens.length && line.tokens[i].shadingColor) {
          pillEnd += line.tokens[i].width;
          i++;
        }
        page.drawRectangle({
          x: pillCursor - 1,
          y: baselineY - fs * 0.25,
          width: Math.max(4, pillEnd - pillCursor + 2),
          height: fs * 1.25,
          color: bg,
          borderColor: bc,
          borderWidth: bc ? 0.5 : 0,
        });
        pillCursor = pillEnd;
      } else {
        pillCursor += tok.width;
        i++;
      }
    }

    // Draw foreground text and vector icons
    let tx = drawX;
    for (const tok of line.tokens) {
      if (tok.kind === 'star') {
        drawMiniStar(page, tx + tok.width / 2, baselineY + tok.fontSize * 0.3, tok.fontSize * 0.38, tok.color);
      } else if (tok.kind === 'arrow') {
        drawDownArrowBadge(page, tx + 1, baselineY - tok.fontSize * 0.1, tok.fontSize * 0.85);
      } else if (tok.kind === 'text') {
        page.drawText(tok.text, {
          x: tx,
          y: baselineY,
          size: tok.fontSize,
          font: tok.font,
          color: tok.color,
        });
      }
      tx += tok.width;
    }

    cursorY -= line.lineHeight;
  });

  cursorY -= shadePad;

  if (mp.borderBottomColor) {
    page.drawLine({
      start: { x: boxX, y: cursorY + 1 },
      end: { x: boxX + boxW, y: cursorY + 1 },
      thickness: mp.borderBottomSize || 1,
      color: mp.borderBottomColor,
    });
  }

  return cursorY - mp.spaceAfterPt;
}

export async function renderDocumentModelToPdf(
  model: DocumentModel,
  fileName: string
): Promise<{ blob: Blob; fileName: string; pageCount: number }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizeWinAnsiKeepMarkers(model.metadata.title).replace(/__ICON_\w+__/g, ''));
  pdfDoc.setAuthor(sanitizeWinAnsiKeepMarkers(model.metadata.docente || 'Docente SEDUC-SP'));
  pdfDoc.setCreator('Currículo Priorizado SEDUC-SP');

  const fonts: FontBundle = {
    regular: await pdfDoc.embedFont(StandardFonts.TimesRoman),
    bold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
    italic: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
    boldItalic: await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
  };

  const imageCache = new Map<string, PDFImage>();
  const getCachedImage = async (dataUri: string): Promise<PDFImage | null> => {
    const cached = imageCache.get(dataUri);
    if (cached) return cached;
    const bytes = decodeBase64DataUri(dataUri);
    if (!bytes || bytes.length < 8) return null;
    if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
      return null;
    }
    try {
      const img = await pdfDoc.embedPng(bytes);
      imageCache.set(dataUri, img);
      return img;
    } catch {
      return null;
    }
  };

  const pageWidth = model.page.widthMm * MM_TO_PT;
  const pageHeight = model.page.heightMm * MM_TO_PT;
  const mLeft = Math.max(18, Math.min(90, model.page.marginsMm.left * MM_TO_PT));
  const mRight = Math.max(18, Math.min(90, model.page.marginsMm.right * MM_TO_PT));
  const mTop = Math.max(18, Math.min(90, model.page.marginsMm.top * MM_TO_PT));
  const mBottom = Math.max(20, Math.min(90, model.page.marginsMm.bottom * MM_TO_PT));
  const contentWidth = pageWidth - mLeft - mRight;
  const footerReserve = model.footer.hideRunningFooter ? 4 : 16;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - mTop;

  const newPage = () => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    cursorY = pageHeight - mTop;
  };

  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt < mBottom + footerReserve && cursorY < pageHeight - mTop - 2) {
      newPage();
    }
  };

  const usablePageHeight = () => pageHeight - mTop - mBottom - footerReserve;

  const drawTable = async (block: DocTableBlock) => {
    if (block.spaceBeforePt && block.spaceBeforePt > 0) {
      cursorY -= block.spaceBeforePt;
    }

    const colWidths = block.colWidthsPercent.map((pct) => (pct / 100) * contentWidth);
    const outerSpec = block.borders?.outer;
    const innerSpec = block.borders?.inner;
    const topSpec = block.borders?.top ?? outerSpec;
    const bottomSpec = block.borders?.bottom ?? outerSpec;
    const leftSpec = block.borders?.left ?? outerSpec;
    const rightSpec = block.borders?.right ?? outerSpec;

    const totalRows = block.rows.length;

    for (let rIdx = 0; rIdx < totalRows; rIdx++) {
      const row: DocTableRow = block.rows[rIdx];
      const padDefaults = { top: 3.5, bottom: 3.5, left: 5, right: 5 };

      // Measure every cell in the row
      interface MeasuredCell {
        cell: DocTableCell;
        x: number;
        w: number;
        pad: { top: number; bottom: number; left: number; right: number };
        img: PDFImage | null;
        imgW: number;
        imgH: number;
        paragraphs: MeasuredParagraph[];
        contentH: number;
      }

      const measuredCells: MeasuredCell[] = [];
      let colOffset = 0;
      let maxRowH = row.heightPt ?? 0;

      for (const cell of row.cells) {
        const span = cell.colSpan || 1;
        let cellW = 0;
        for (let s = 0; s < span; s++) {
          cellW += colWidths[colOffset + s] ?? colWidths[colWidths.length - 1] ?? 0;
        }
        const cellX =
          mLeft +
          colWidths.slice(0, colOffset).reduce((sum, w) => sum + w, 0);
        colOffset += span;

        const pad = cell.paddingPt ?? padDefaults;
        let img: PDFImage | null = null;
        let imgW = 0;
        let imgH = 0;
        if (cell.image) {
          img = await getCachedImage(cell.image.base64DataUri);
          if (img) {
            imgW = Math.min(cellW - pad.left - pad.right, cell.image.widthPt);
            imgH = cell.image.heightPt
              ? cell.image.heightPt
              : (imgW * img.height) / img.width;
          }
        }

        const pSpecs = cellToParagraphSpecs(cell, model);
        const fallbackColor = hexToRgb(cell.textColorHex, rgb(0, 0, 0));
        const fallbackSize = cell.fontSizePt || model.styles.baseFontSizePt;
        const mParagraphs = pSpecs.map((ps) =>
          wrapParagraph(ps, cellW - pad.left - pad.right, fonts, fallbackSize, fallbackColor)
        );
        const pHeight = mParagraphs.reduce((sum, mp) => sum + mp.heightPt, 0);
        const totalContentH = pad.top + (img ? imgH + (pHeight > 0 ? 3 : 0) : 0) + pHeight + pad.bottom;

        if (row.heightPt === undefined && totalContentH > maxRowH) {
          maxRowH = totalContentH;
        }

        measuredCells.push({
          cell,
          x: cellX,
          w: cellW,
          pad,
          img,
          imgW,
          imgH,
          paragraphs: mParagraphs,
          contentH: totalContentH,
        });
      }

      const drawCellBordersAndBg = (
        mc: MeasuredCell,
        cIdx: number,
        rowTopY: number,
        rowH: number,
        isSliceTop: boolean,
        isSliceBottom: boolean
      ) => {
        if (mc.cell.backgroundColorHex) {
          page.drawRectangle({
            x: mc.x,
            y: rowTopY - rowH,
            width: mc.w,
            height: rowH,
            color: hexToRgb(mc.cell.backgroundColorHex),
          });
        }
        const isFirstRow = rIdx === 0 && isSliceTop;
        const isLastRow = rIdx === totalRows - 1 && isSliceBottom;
        const isFirstCol = cIdx === 0;
        const isLastCol = cIdx === measuredCells.length - 1;

        drawBorderLine(
          page,
          mc.x,
          rowTopY,
          mc.x + mc.w,
          rowTopY,
          mc.cell.borders?.top ?? (isFirstRow ? topSpec : innerSpec)
        );
        drawBorderLine(
          page,
          mc.x,
          rowTopY - rowH,
          mc.x + mc.w,
          rowTopY - rowH,
          mc.cell.borders?.bottom ?? (isLastRow ? bottomSpec : innerSpec)
        );
        drawBorderLine(
          page,
          mc.x,
          rowTopY,
          mc.x,
          rowTopY - rowH,
          mc.cell.borders?.left ?? (isFirstCol ? leftSpec : innerSpec)
        );
        drawBorderLine(
          page,
          mc.x + mc.w,
          rowTopY,
          mc.x + mc.w,
          rowTopY - rowH,
          mc.cell.borders?.right ?? (isLastCol ? rightSpec : innerSpec)
        );
      };

      // If row fits on a single page, keep it intact (cantSplit)
      if (maxRowH <= usablePageHeight()) {
        ensureSpace(maxRowH);
        const rowTopY = cursorY;

        // First paint backgrounds
        measuredCells.forEach((mc) => {
          if (mc.cell.backgroundColorHex) {
            page.drawRectangle({
              x: mc.x,
              y: rowTopY - maxRowH,
              width: mc.w,
              height: maxRowH,
              color: hexToRgb(mc.cell.backgroundColorHex),
            });
          }
        });

        // Draw content
        measuredCells.forEach((mc) => {
          let py = rowTopY - mc.pad.top;
          if (mc.cell.verticalAlign === 'center') {
            py = rowTopY - Math.max(mc.pad.top, (maxRowH - (mc.contentH - mc.pad.top - mc.pad.bottom)) / 2);
          } else if (mc.cell.verticalAlign === 'bottom') {
            py = rowTopY - maxRowH + (mc.contentH - mc.pad.top);
          }

          if (mc.img) {
            let ix = mc.x + mc.pad.left;
            if (mc.cell.image?.align === 'center') {
              ix += (mc.w - mc.pad.left - mc.pad.right - mc.imgW) / 2;
            } else if (mc.cell.image?.align === 'right') {
              ix += mc.w - mc.pad.left - mc.pad.right - mc.imgW;
            }
            page.drawImage(mc.img, {
              x: ix,
              y: py - mc.imgH,
              width: mc.imgW,
              height: mc.imgH,
            });
            py -= mc.imgH + 3;
          }

          for (const mp of mc.paragraphs) {
            py = drawMeasuredParagraph(page, mp, mc.x, py, mc.w, mc.pad.left, mc.pad.right);
          }
        });

        // Draw borders cleanly on top of backgrounds
        measuredCells.forEach((mc, cIdx) => {
          const isFirstRow = rIdx === 0;
          const isLastRow = rIdx === totalRows - 1;
          const isFirstCol = cIdx === 0;
          const isLastCol = cIdx === measuredCells.length - 1;

          drawBorderLine(
            page,
            mc.x,
            rowTopY,
            mc.x + mc.w,
            rowTopY,
            mc.cell.borders?.top ?? (isFirstRow ? topSpec : innerSpec)
          );
          drawBorderLine(
            page,
            mc.x,
            rowTopY - maxRowH,
            mc.x + mc.w,
            rowTopY - maxRowH,
            mc.cell.borders?.bottom ?? (isLastRow ? bottomSpec : innerSpec)
          );
          drawBorderLine(
            page,
            mc.x,
            rowTopY,
            mc.x,
            rowTopY - maxRowH,
            mc.cell.borders?.left ?? (isFirstCol ? leftSpec : innerSpec)
          );
          drawBorderLine(
            page,
            mc.x + mc.w,
            rowTopY,
            mc.x + mc.w,
            rowTopY - maxRowH,
            mc.cell.borders?.right ?? (isLastCol ? rightSpec : innerSpec)
          );
        });

        cursorY -= maxRowH;
      } else {
        // Ultra-tall row (e.g., Global AE list with 40 items): slice paragraph-by-paragraph across pages
        const pCursors = measuredCells.map(() => 0);
        let firstSlice = true;

        while (measuredCells.some((mc, idx) => pCursors[idx] < mc.paragraphs.length)) {
          if (cursorY - 28 < mBottom + footerReserve) {
            newPage();
          }
          const sliceTopY = cursorY;
          const availH = sliceTopY - mBottom - footerReserve;

          let sliceH = 12;
          const sliceBatches: MeasuredParagraph[][] = measuredCells.map((mc, cIdx) => {
            const batch: MeasuredParagraph[] = [];
            let used = mc.pad.top + mc.pad.bottom;
            while (pCursors[cIdx] < mc.paragraphs.length) {
              const mp = mc.paragraphs[pCursors[cIdx]];
              if (batch.length > 0 && used + mp.heightPt > availH) break;
              batch.push(mp);
              used += mp.heightPt;
              pCursors[cIdx]++;
            }
            if (used > sliceH) sliceH = Math.min(availH, used);
            return batch;
          });

          const isLastSlice = measuredCells.every((mc, idx) => pCursors[idx] >= mc.paragraphs.length);

          measuredCells.forEach((mc, cIdx) => {
            drawCellBordersAndBg(mc, cIdx, sliceTopY, sliceH, firstSlice, isLastSlice);
            let py = sliceTopY - mc.pad.top;
            for (const mp of sliceBatches[cIdx]) {
              py = drawMeasuredParagraph(page, mp, mc.x, py, mc.w, mc.pad.left, mc.pad.right);
            }
          });

          cursorY -= sliceH;
          firstSlice = false;
          if (!isLastSlice) {
            newPage();
          }
        }
      }
    }

    if (block.spaceAfterPt && block.spaceAfterPt > 0) {
      cursorY -= block.spaceAfterPt;
    }
  };

  for (const block of model.blocks) {
    switch (block.type) {
      case 'pageBreak': {
        newPage();
        break;
      }
      case 'divider': {
        if (block.spaceBeforePt) cursorY -= block.spaceBeforePt;
        ensureSpace(block.sizePt + 4);
        drawBorderLine(page, mLeft, cursorY, pageWidth - mRight, cursorY, {
          style: block.style || 'solid',
          colorHex: block.colorHex,
          sizePt: block.sizePt,
        });
        cursorY -= block.sizePt + (block.spaceAfterPt ?? 6);
        break;
      }
      case 'heading': {
        const fontSize = block.level === 1 ? 15 : block.level === 2 ? 12.5 : 11;
        const mp = wrapParagraph(
          {
            runs: [
              {
                text: block.text,
                bold: true,
                fontSizePt: fontSize,
                colorHex: block.colorHex || '#000000',
              },
            ],
            align: block.align || 'left',
            spaceBeforePt: block.spaceBeforePt ?? 2,
            spaceAfterPt: block.spaceAfterPt ?? 4,
          },
          contentWidth,
          fonts,
          fontSize,
          rgb(0, 0, 0)
        );
        ensureSpace(mp.heightPt);
        cursorY = drawMeasuredParagraph(page, mp, mLeft, cursorY, contentWidth, 0, 0);
        break;
      }
      case 'paragraph': {
        const fontSize = block.fontSizePt || model.styles.baseFontSizePt;
        const runs: DocTextRun[] =
          block.runs && block.runs.length > 0
            ? block.runs
            : [
                {
                  text: block.text,
                  bold: block.bold,
                  italic: block.italic,
                  fontSizePt: fontSize,
                  colorHex: block.colorHex || '#000000',
                },
              ];
        const mp = wrapParagraph(
          {
            runs,
            align: block.align || 'left',
            spaceBeforePt: block.spaceBeforePt ?? 0,
            spaceAfterPt: block.spaceAfterPt ?? 2,
            shadingHex: block.backgroundColorHex,
          },
          contentWidth,
          fonts,
          fontSize,
          rgb(0, 0, 0)
        );
        ensureSpace(mp.heightPt);
        cursorY = drawMeasuredParagraph(page, mp, mLeft, cursorY, contentWidth, 0, 0);
        break;
      }
      case 'table': {
        await drawTable(block);
        break;
      }
    }
  }

  // Subtle running footer page numbers on Oficial plans (EFAPE has its own week footer strip)
  const pages = pdfDoc.getPages();
  if (model.footer.showPageNumbers && !model.footer.hideRunningFooter) {
    const footerColor = hexToRgb('#64748B');
    pages.forEach((p, idx) => {
      const text = sanitizeWinAnsiKeepMarkers(
        `${model.footer.leftText || 'SEDUC-SP'}   |   Página ${idx + 1} de ${pages.length}`
      );
      const tw = fonts.regular.widthOfTextAtSize(text, 8);
      p.drawText(text, {
        x: Math.max(mLeft, pageWidth - mRight - tw),
        y: Math.max(10, mBottom - 12),
        size: 8,
        font: fonts.regular,
        color: footerColor,
      });
    });
  }

  const pdfBytes = await pdfDoc.save();
  const blobBytes = new Uint8Array(pdfBytes.byteLength);
  blobBytes.set(pdfBytes);
  return {
    blob: new Blob([blobBytes], { type: 'application/pdf' }),
    fileName,
    pageCount: pages.length,
  };
}
