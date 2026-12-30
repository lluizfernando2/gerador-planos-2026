import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { LOGO_SP_BASE64 } from '../../data/logoSp';
import { AcademicYear, MarginSettings, PlanDisplayOptions, PlanFormat, WeekPlan } from '../../types';
import { getPriorityExamForSegment, stripSkillCodesFromText } from '../curriculum/prioritySkills';
import {
  detectScalarFieldFromLabel,
  resolveScalarTagAlias,
} from '../templates/templateContextBuilder';
import type { TemplatePlanContext, TemplateScalarKey } from '../templates/templateTypes';

export const MAX_PDF_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const CM_TO_PT = 28.3464567;
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

export interface PdfGenerationResult {
  blob: Blob;
  fileName: string;
  pageCount: number;
}

export interface CustomPdfSection {
  id: string;
  heading: string;
  body: string;
}

export interface CustomPdfDraft {
  title: string;
  subtitle: string;
  schoolName: string;
  docenteName: string;
  subjectLabel: string;
  gradeLabel: string;
  bimesterLabel: string;
  academicYear: AcademicYear;
  orientation: 'portrait' | 'landscape';
  fontSize: 11 | 13 | 15;
  includeLogo: boolean;
  margins: MarginSettings;
  sections: CustomPdfSection[];
}

export interface InspectedPdfPage {
  pageIndex: number;
  widthPt: number;
  heightPt: number;
}

export interface InspectedPdfFormField {
  name: string;
  label: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'other';
  value: string;
  checked?: boolean;
  options?: string[];
  suggestedScalarKey: TemplateScalarKey | null;
}

export interface InspectedPdfModel {
  fileName: string;
  fileSize: number;
  pageCount: number;
  pages: InspectedPdfPage[];
  formFields: InspectedPdfFormField[];
}

export type PdfOverlayColor = 'ink' | 'blue' | 'red' | 'green';

export interface PdfTextOverlay {
  id: string;
  /** 0-based index against the original/current page list */
  pageIndex: number;
  /** Normalized 0..1 from left edge of page */
  xPct: number;
  /** Normalized 0..1 from top edge of page */
  yPct: number;
  /** Normalized width 0.1..0.95 of page width */
  widthPct: number;
  text: string;
  fontSize: number;
  bold: boolean;
  color: PdfOverlayColor;
  /** When true, paints an opaque white rectangle behind the text to replace/cover existing PDF text */
  coverBackground: boolean;
}

export interface PdfLogoOverlay {
  id: string;
  pageIndex: number;
  xPct: number;
  yPct: number;
  widthPct: number;
}

export interface PdfEditPayload {
  formValues: Record<string, string | boolean>;
  textOverlays: PdfTextOverlay[];
  logoOverlays: PdfLogoOverlay[];
  /** 0-based original page indices to keep (or -1 for an inserted blank A4 page) */
  pagePlan?: Array<{ kind: 'original'; sourceIndex: number } | { kind: 'blank'; orientation: 'portrait' | 'landscape' }>;
  outputFileName?: string;
}

/**
 * Strips HTML markup from lesson plan fields and decodes common HTML entities.
 */
export function stripHtmlToPlainText(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/<button[^>]*>[\s\S]*?<\/button>/gi, '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&middot;/gi, ' · ')
    .replace(/&bull;/gi, '- ')
    .replace(/&mdash;/gi, ' - ')
    .replace(/&ndash;/gi, '-')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Ensures text contains only characters encodable by pdf-lib WinAnsi StandardFonts,
 * preserving all Portuguese diacritics (áàâãéêíóôõúç, º, ª, °, etc.).
 */
export function sanitizeForPdfWinAnsi(raw: string): string {
  if (!raw) return '';
  const normalized = String(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s*\u2014\s*/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ');

  let out = '';
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (
      code === 0x0a ||
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff)
    ) {
      out += normalized[i];
    }
  }
  return out;
}

function resolvePdfColor(color: PdfOverlayColor) {
  switch (color) {
    case 'blue':
      return rgb(0.114, 0.306, 0.847); // #1D4ED8
    case 'red':
      return rgb(0.725, 0.11, 0.11); // #B91C1C
    case 'green':
      return rgb(0.082, 0.502, 0.239); // #15803D
    default:
      return rgb(0.059, 0.09, 0.165); // #0F172A
  }
}

export function wrapPdfText(
  rawText: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = sanitizeForPdfWinAnsi(rawText);
  if (!safe.trim()) return [];
  const safeMaxWidth = Math.max(24, maxWidth);
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= safeMaxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
        }
        // Handle single very long word by splitting characters
        if (font.widthOfTextAtSize(word, fontSize) > safeMaxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= safeMaxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

function decodeBase64DataUri(dataUri: string): Uint8Array | null {
  const idx = dataUri.indexOf(',');
  if (idx === -1) return null;
  const b64 = dataUri.slice(idx + 1).trim();
  if (!b64) return null;

  try {
    if (typeof atob === 'function') {
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
  } catch {
    return null;
  }
  return null;
}

async function tryEmbedSeducLogo(pdfDoc: PDFDocument) {
  const bytes = decodeBase64DataUri(LOGO_SP_BASE64);
  if (!bytes || bytes.length < 8) return null;
  // Validate PNG signature: 89 50 4E 47
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    return null;
  }
  try {
    return await pdfDoc.embedPng(bytes);
  } catch {
    return null;
  }
}

export function validatePdfFile(fileName: string, fileSize: number, buffer: ArrayBuffer): void {
  const clean = (fileName || '').trim().toLowerCase();
  if (!clean.endsWith('.pdf')) {
    throw new Error('Selecione um arquivo PDF (.pdf) válido.');
  }
  if (fileSize <= 0 || buffer.byteLength <= 0) {
    throw new Error('O arquivo PDF enviado está vazio.');
  }
  if (fileSize > MAX_PDF_FILE_BYTES || buffer.byteLength > MAX_PDF_FILE_BYTES) {
    throw new Error('O PDF excede o limite de 25 MB. Tente um arquivo menor.');
  }
  const head = new Uint8Array(buffer.slice(0, 5));
  const sig = String.fromCharCode(...head);
  if (!sig.startsWith('%PDF')) {
    throw new Error(`O arquivo "${fileName}" não possui assinatura PDF válida.`);
  }
}

function slugSafe(value: string): string {
  return (value || 'documento')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'documento';
}

/**
 * Generates a formatted, multi-page A4 landscape PDF from a generated lesson plan.
 */
export async function generateLessonPlanPdfBlob(options: {
  escola: string;
  docente: string;
  segmento: string;
  componente: string;
  serie: string;
  bimestre: string;
  semanas: WeekPlan[];
  trabalhosDate: string;
  avaliacoesDate: string;
  academicYear?: AcademicYear;
  format: PlanFormat;
  margins: MarginSettings;
  displayOptions?: PlanDisplayOptions;
}): Promise<PdfGenerationResult> {
  const pdfDoc = await PDFDocument.create();
  const year = options.academicYear || '2027';
  pdfDoc.setTitle(
    sanitizeForPdfWinAnsi(`Plano de Ensino ${year} - ${options.componente} - ${options.serie}`)
  );
  pdfDoc.setAuthor(sanitizeForPdfWinAnsi(options.docente || 'Docente SEDUC-SP'));
  pdfDoc.setCreator('Currículo Priorizado SEDUC-SP');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const logoImage = await tryEmbedSeducLogo(pdfDoc);

  // Landscape A4
  const pageWidth = A4_HEIGHT_PT;
  const pageHeight = A4_WIDTH_PT;
  const mLeft = Math.max(24, Math.min(90, (options.margins.left || 1.27) * CM_TO_PT));
  const mRight = Math.max(24, Math.min(90, (options.margins.right || 1.27) * CM_TO_PT));
  const mTop = Math.max(24, Math.min(90, (options.margins.top || 1.27) * CM_TO_PT));
  const mBottom = Math.max(28, Math.min(90, (options.margins.bottom || 1.27) * CM_TO_PT));
  const contentWidth = pageWidth - mLeft - mRight;
  const footerReserve = 18;

  const inkDark = rgb(0.059, 0.09, 0.165);
  const inkMuted = rgb(0.28, 0.33, 0.41);
  const navy = rgb(0.114, 0.251, 0.569);
  const accentRed = rgb(0.725, 0.11, 0.11);
  const borderCol = rgb(0.78, 0.82, 0.88);
  const headerTint = rgb(0.94, 0.96, 0.99);
  const zebraTint = rgb(0.975, 0.982, 0.992);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - mTop;

  // Institutional Header
  const headerTopY = cursorY;
  let logoWidthUsed = 0;
  if (logoImage) {
    const targetH = 44;
    const scale = targetH / logoImage.height;
    const targetW = logoImage.width * scale;
    page.drawImage(logoImage, {
      x: mLeft,
      y: headerTopY - targetH,
      width: targetW,
      height: targetH,
    });
    logoWidthUsed = targetW + 14;
  }

  const titleX = mLeft + logoWidthUsed;
  page.drawText(sanitizeForPdfWinAnsi('SECRETARIA DA EDUCAÇÃO DO ESTADO DE SÃO PAULO'), {
    x: titleX,
    y: headerTopY - 14,
    size: 10,
    font: fontBold,
    color: navy,
  });
  page.drawText(
    sanitizeForPdfWinAnsi(
      `PLANO DE ENSINO ${year} - ${options.componente || 'Componente Curricular'}`
    ),
    {
      x: titleX,
      y: headerTopY - 30,
      size: 14,
      font: fontBold,
      color: inkDark,
    }
  );
  page.drawText(
    sanitizeForPdfWinAnsi(
      `${options.escola || 'E.E. Unidade Escolar'}  |  ${options.segmento || 'Ensino Fundamental'}`
    ),
    {
      x: titleX,
      y: headerTopY - 43,
      size: 9.5,
      font: fontRegular,
      color: inkMuted,
    }
  );

  cursorY = headerTopY - 52;
  page.drawLine({
    start: { x: mLeft, y: cursorY },
    end: { x: pageWidth - mRight, y: cursorY },
    thickness: 1.5,
    color: accentRed,
  });
  cursorY -= 12;

  // Metadata Box (2 rows x 3 cols)
  const metaRows = [
    [
      { label: 'Unidade Escolar', value: options.escola || 'E.E. Unidade Escolar' },
      { label: 'Docente', value: options.docente || 'Docente Responsável' },
      { label: 'Ano Letivo / Bimestre', value: `${year} - ${options.bimestre}` },
    ],
    [
      { label: 'Componente Curricular', value: options.componente || '-' },
      { label: 'Ano / Série', value: options.serie || '-' },
      {
        label: 'Trabalhos / Avaliações',
        value: `${options.trabalhosDate || '-'} | ${options.avaliacoesDate || '-'}`,
      },
    ],
  ];

  const metaColW = contentWidth / 3;
  const metaRowH = 28;
  for (const row of metaRows) {
    row.forEach((cell, idx) => {
      const cx = mLeft + idx * metaColW;
      page.drawRectangle({
        x: cx,
        y: cursorY - metaRowH,
        width: metaColW,
        height: metaRowH,
        color: headerTint,
        borderColor: borderCol,
        borderWidth: 0.6,
      });
      page.drawText(sanitizeForPdfWinAnsi(cell.label), {
        x: cx + 6,
        y: cursorY - 10,
        size: 7.5,
        font: fontBold,
        color: navy,
      });
      const valLines = wrapPdfText(cell.value, fontRegular, 9, metaColW - 12);
      page.drawText(valLines[0] || '-', {
        x: cx + 6,
        y: cursorY - 22,
        size: 9,
        font: fontRegular,
        color: inkDark,
      });
    });
    cursorY -= metaRowH;
  }

  cursorY -= 12;

  const opts = options.displayOptions;
  const highlightPriority = opts ? opts.highlightPrioritySkills !== false : true;
  const includeSkillCodes = opts ? opts.includeSkillCodes !== false : true;
  const examName = getPriorityExamForSegment(options.segmento);
  const weeks = options.semanas || [];

  if (highlightPriority) {
    const pCodes = new Set<string>();
    const pNotes = new Set<string>();
    let pWeeks = 0;
    weeks.forEach((w) => {
      if (w.prioritySummary && w.prioritySummary.lessonCount > 0) {
        pWeeks++;
        w.prioritySummary.codes.forEach((c) => pCodes.add(c));
        w.prioritySummary.focusNotes.forEach((n) => pNotes.add(n));
      }
    });

    if (pWeeks > 0) {
      const summaryParts: string[] = [
        `Presente(s) em ${pWeeks} semana(s) do bimestre.`,
      ];
      if (includeSkillCodes && pCodes.size > 0) {
        summaryParts.push(`Códigos: ${Array.from(pCodes).join(', ')}`);
      }
      if (pNotes.size > 0) {
        summaryParts.push(Array.from(pNotes).slice(0, 3).join(' | '));
      }
      const bannerTitle =
        examName === 'Provão Paulista'
          ? 'HABILIDADES PRIORITÁRIAS - PROVÃO PAULISTA / ENEM'
          : 'HABILIDADES PRIORITÁRIAS - SARESP (ANOS FINAIS)';
      const bodyLines = wrapPdfText(summaryParts.join('  '), fontRegular, 8, contentWidth - 16).slice(0, 3);
      const bannerH = 18 + bodyLines.length * 10.5 + 6;
      const amberBg = rgb(0.996, 0.953, 0.78); // #FEF3C7
      const amberBorder = rgb(0.851, 0.467, 0.024); // #D97706
      const amberText = rgb(0.471, 0.208, 0.059); // #78350F

      page.drawRectangle({
        x: mLeft,
        y: cursorY - bannerH,
        width: contentWidth,
        height: bannerH,
        color: amberBg,
        borderColor: amberBorder,
        borderWidth: 0.9,
      });
      page.drawText(sanitizeForPdfWinAnsi(bannerTitle), {
        x: mLeft + 8,
        y: cursorY - 12,
        size: 8.5,
        font: fontBold,
        color: amberText,
      });
      let by = cursorY - 24;
      bodyLines.forEach((ln) => {
        page.drawText(ln, {
          x: mLeft + 8,
          y: by,
          size: 8,
          font: fontRegular,
          color: inkDark,
        });
        by -= 10.5;
      });
      cursorY -= bannerH + 10;
    }
  }

  // Weekly Schedule Table
  const columns = [
    { label: 'Semana / Período', pct: 0.13 },
    { label: 'Aulas', pct: 0.09 },
    { label: 'Conteúdos / Objetos', pct: 0.24 },
    { label: 'Habilidades / AE', pct: 0.22 },
    { label: 'Objetivos (Bloom)', pct: 0.16 },
    { label: 'Estratégias e Avaliação', pct: 0.16 },
  ];
  const colWidths = columns.map((c) => c.pct * contentWidth);
  const tableHeaderH = 22;

  const drawTableHeader = () => {
    let cx = mLeft;
    columns.forEach((col, i) => {
      const w = colWidths[i];
      page.drawRectangle({
        x: cx,
        y: cursorY - tableHeaderH,
        width: w,
        height: tableHeaderH,
        color: navy,
        borderColor: navy,
        borderWidth: 0.6,
      });
      page.drawText(sanitizeForPdfWinAnsi(col.label), {
        x: cx + 5,
        y: cursorY - 14.5,
        size: 8.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
      cx += w;
    });
    cursorY -= tableHeaderH;
  };

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < mBottom + footerReserve) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - mTop;
      drawTableHeader();
    }
  };

  drawTableHeader();

  const bodySize = 8.5;
  const lineH = 11.2;
  const cellPadX = 5;
  const cellPadY = 5;

  weeks.forEach((week, rowIdx) => {
    const weekLabel = week.periodo
      ? `Semana ${week.semana || rowIdx + 1}\n${week.periodo}`
      : `Semana ${week.semana || rowIdx + 1}`;
    let aePlain = stripHtmlToPlainText(week.ae || '-');
    let bloomPlain = stripHtmlToPlainText(week.acoes_bloom || '-');
    if (!highlightPriority) {
      aePlain = aePlain.replace(/★?\s*Prioritária\s+(?:SARESP|Provão Paulista)\s*/gi, '').trim();
    } else if (
      week.prioritySummary &&
      week.prioritySummary.lessonCount > 0 &&
      !/priorit[aá]ria\s+(?:saresp|prov[aã]o\s+paulista)/i.test(aePlain)
    ) {
      aePlain = `[PRIORITÁRIA ${week.prioritySummary.exam.toUpperCase()}]\n${aePlain}`;
    }
    if (!includeSkillCodes) {
      aePlain = stripSkillCodesFromText(aePlain);
      bloomPlain = stripSkillCodesFromText(bloomPlain);
    }

    const rawCells = [
      stripHtmlToPlainText(weekLabel),
      stripHtmlToPlainText(week.aulas_escopo || '-'),
      stripHtmlToPlainText(week.conteudos || '-'),
      aePlain,
      bloomPlain,
      stripHtmlToPlainText(
        [week.estrategia, week.estrategia_verificacao, week.avaliacao].filter(Boolean).join('\n') || '-'
      ),
    ];

    const wrappedCols = rawCells.map((txt, cIdx) => {
      const lines = wrapPdfText(txt, cIdx === 0 ? fontBold : fontRegular, bodySize, colWidths[cIdx] - cellPadX * 2);
      return lines.length > 0 ? lines : ['-'];
    });

    const maxAvailableH = pageHeight - mTop - mBottom - footerReserve - tableHeaderH - 8;
    const maxLinesPerSlice = Math.max(4, Math.floor((maxAvailableH - cellPadY * 2) / lineH));
    const totalLines = Math.max(...wrappedCols.map((l) => l.length));

    for (let offset = 0; offset < totalLines; offset += maxLinesPerSlice) {
      const sliceCols = wrappedCols.map((lines) => lines.slice(offset, offset + maxLinesPerSlice));
      const sliceMaxLines = Math.max(1, ...sliceCols.map((l) => l.length));
      const rowH = sliceMaxLines * lineH + cellPadY * 2;

      ensureSpace(rowH);

      let cx = mLeft;
      const fillBg = rowIdx % 2 === 1 ? zebraTint : rgb(1, 1, 1);
      sliceCols.forEach((lines, cIdx) => {
        const w = colWidths[cIdx];
        page.drawRectangle({
          x: cx,
          y: cursorY - rowH,
          width: w,
          height: rowH,
          color: fillBg,
          borderColor: borderCol,
          borderWidth: 0.5,
        });
        let ty = cursorY - cellPadY - bodySize;
        const f = cIdx === 0 ? fontBold : fontRegular;
        for (const ln of lines) {
          if (ln) {
            page.drawText(ln, {
              x: cx + cellPadX,
              y: ty,
              size: bodySize,
              font: f,
              color: inkDark,
            });
          }
          ty -= lineH;
        }
        cx += w;
      });
      cursorY -= rowH;
    }
  });

  // Page numbers
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    const footerText = sanitizeForPdfWinAnsi(
      `Currículo Priorizado · SEDUC-SP (${year}) · ${options.componente} · ${options.serie} · Página ${idx + 1} de ${pages.length}`
    );
    p.drawText(footerText, {
      x: mLeft,
      y: Math.max(12, mBottom - 14),
      size: 8,
      font: fontRegular,
      color: inkMuted,
    });
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const fileName = `Plano_Ensino_${year}_${slugSafe(options.componente)}_${slugSafe(options.serie)}.pdf`;
  return { blob, fileName, pageCount: pages.length };
}

/**
 * Creates a brand-new formatted PDF document from custom teacher sections.
 */
export async function createCustomPdfBlob(draft: CustomPdfDraft): Promise<PdfGenerationResult> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizeForPdfWinAnsi(draft.title || 'Documento Escolar'));
  pdfDoc.setAuthor(sanitizeForPdfWinAnsi(draft.docenteName || 'Docente'));
  pdfDoc.setCreator('Currículo Priorizado SEDUC-SP');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const logoImage = draft.includeLogo ? await tryEmbedSeducLogo(pdfDoc) : null;

  const isLandscape = draft.orientation === 'landscape';
  const pageWidth = isLandscape ? A4_HEIGHT_PT : A4_WIDTH_PT;
  const pageHeight = isLandscape ? A4_WIDTH_PT : A4_HEIGHT_PT;
  const mLeft = Math.max(28, Math.min(90, (draft.margins.left || 2.0) * CM_TO_PT));
  const mRight = Math.max(28, Math.min(90, (draft.margins.right || 2.0) * CM_TO_PT));
  const mTop = Math.max(28, Math.min(90, (draft.margins.top || 2.0) * CM_TO_PT));
  const mBottom = Math.max(32, Math.min(90, (draft.margins.bottom || 2.0) * CM_TO_PT));
  const contentWidth = pageWidth - mLeft - mRight;
  const footerReserve = 22;

  const inkDark = rgb(0.059, 0.09, 0.165);
  const inkMuted = rgb(0.28, 0.33, 0.41);
  const navy = rgb(0.114, 0.306, 0.847);
  const borderCol = rgb(0.8, 0.84, 0.9);
  const tintBg = rgb(0.95, 0.97, 1);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - mTop;

  // Header with optional SEDUC-SP logo
  const topY = cursorY;
  let offsetLeft = 0;
  if (logoImage) {
    const h = 44;
    const w = (logoImage.width / logoImage.height) * h;
    page.drawImage(logoImage, { x: mLeft, y: topY - h, width: w, height: h });
    offsetLeft = w + 14;
  }

  const titleLines = wrapPdfText(
    draft.title || 'Plano de Ensino',
    fontBold,
    16,
    contentWidth - offsetLeft
  );
  let headerTextY = topY - 15;
  titleLines.forEach((ln) => {
    page.drawText(ln, {
      x: mLeft + offsetLeft,
      y: headerTextY,
      size: 16,
      font: fontBold,
      color: inkDark,
    });
    headerTextY -= 19;
  });

  if (draft.subtitle.trim()) {
    const subLines = wrapPdfText(draft.subtitle, fontRegular, 10.5, contentWidth - offsetLeft);
    subLines.forEach((ln) => {
      page.drawText(ln, {
        x: mLeft + offsetLeft,
        y: headerTextY,
        size: 10.5,
        font: fontRegular,
        color: inkMuted,
      });
      headerTextY -= 14;
    });
  }

  cursorY = Math.min(topY - (logoImage ? 50 : 20), headerTextY - 4);
  page.drawLine({
    start: { x: mLeft, y: cursorY },
    end: { x: pageWidth - mRight, y: cursorY },
    thickness: 1.4,
    color: navy,
  });
  cursorY -= 14;

  // Metadata strip
  const metaParts = [
    draft.schoolName ? `Escola: ${draft.schoolName}` : '',
    draft.docenteName ? `Docente: ${draft.docenteName}` : '',
    draft.subjectLabel ? `Disciplina: ${draft.subjectLabel}` : '',
    draft.gradeLabel ? `Série: ${draft.gradeLabel}` : '',
    draft.bimesterLabel ? `Período: ${draft.bimesterLabel} (${draft.academicYear})` : '',
  ].filter(Boolean);

  if (metaParts.length > 0) {
    const metaWrapped = wrapPdfText(metaParts.join('  |  '), fontRegular, 10, contentWidth - 16);
    const boxH = metaWrapped.length * 14 + 12;
    page.drawRectangle({
      x: mLeft,
      y: cursorY - boxH,
      width: contentWidth,
      height: boxH,
      color: tintBg,
      borderColor: borderCol,
      borderWidth: 0.7,
    });
    let my = cursorY - 15;
    metaWrapped.forEach((ln) => {
      page.drawText(ln, {
        x: mLeft + 8,
        y: my,
        size: 10,
        font: fontRegular,
        color: inkDark,
      });
      my -= 14;
    });
    cursorY -= boxH + 16;
  }

  const bodySize = draft.fontSize || 11;
  const bodyLineH = Math.round(bodySize * 1.45);
  const headingSize = bodySize + 2.5;

  const nextPage = () => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    cursorY = pageHeight - mTop;
  };

  for (const sec of draft.sections) {
    const head = sec.heading.trim();
    const body = sec.body.trim();
    if (!head && !body) continue;

    if (head) {
      const hLines = wrapPdfText(head, fontBold, headingSize, contentWidth);
      const needed = hLines.length * (headingSize + 5) + 22;
      if (cursorY - needed < mBottom + footerReserve) {
        nextPage();
      }
      for (const ln of hLines) {
        page.drawText(ln, {
          x: mLeft,
          y: cursorY - headingSize,
          size: headingSize,
          font: fontBold,
          color: navy,
        });
        cursorY -= headingSize + 5;
      }
      page.drawLine({
        start: { x: mLeft, y: cursorY + 2 },
        end: { x: pageWidth - mRight, y: cursorY + 2 },
        thickness: 0.6,
        color: borderCol,
      });
      cursorY -= 8;
    }

    if (body) {
      const bLines = wrapPdfText(body, fontRegular, bodySize, contentWidth);
      for (const ln of bLines) {
        if (cursorY - bodyLineH < mBottom + footerReserve) {
          nextPage();
        }
        if (ln) {
          page.drawText(ln, {
            x: mLeft,
            y: cursorY - bodySize,
            size: bodySize,
            font: fontRegular,
            color: inkDark,
          });
        }
        cursorY -= bodyLineH;
      }
      cursorY -= 12;
    }
  }

  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    const foot = sanitizeForPdfWinAnsi(
      `${draft.schoolName || 'Documento Pedagógico'} · Página ${idx + 1} de ${pages.length}`
    );
    p.drawText(foot, {
      x: mLeft,
      y: Math.max(14, mBottom - 16),
      size: 8.5,
      font: fontRegular,
      color: inkMuted,
    });
  });

  const pdfBytes = await pdfDoc.save();
  return {
    blob: new Blob([pdfBytes], { type: 'application/pdf' }),
    fileName: `${slugSafe(draft.title || 'Documento_Escolar')}_${draft.academicYear}.pdf`,
    pageCount: pages.length,
  };
}

/**
 * Generates an official interactive fillable PDF starter template (AcroForm)
 * so teachers can test opening, auto-filling, visually editing, and downloading PDFs immediately.
 */
export async function generateStarterPdfTemplate(
  academicYear: AcademicYear = '2027'
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Modelo Plano de Ensino ${academicYear}`);
  const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const logoImage = await tryEmbedSeducLogo(pdfDoc);

  const margin = 42;
  const contentW = A4_WIDTH_PT - margin * 2;
  const navy = rgb(0.114, 0.251, 0.569);
  const ink = rgb(0.059, 0.09, 0.165);
  const border = rgb(0.74, 0.79, 0.86);
  const fieldBg = rgb(0.97, 0.98, 1);

  let y = A4_HEIGHT_PT - margin;
  if (logoImage) {
    const h = 42;
    const w = (logoImage.width / logoImage.height) * h;
    page.drawImage(logoImage, { x: margin, y: y - h, width: w, height: h });
    page.drawText(sanitizeForPdfWinAnsi('SECRETARIA DA EDUCAÇÃO DO ESTADO DE SÃO PAULO'), {
      x: margin + w + 12,
      y: y - 16,
      size: 10,
      font: fontBold,
      color: navy,
    });
    page.drawText(sanitizeForPdfWinAnsi(`PLANO DE ENSINO BIMESTRAL (${academicYear})`), {
      x: margin + w + 12,
      y: y - 34,
      size: 14,
      font: fontBold,
      color: ink,
    });
    y -= 54;
  } else {
    page.drawText(sanitizeForPdfWinAnsi(`PLANO DE ENSINO BIMESTRAL (${academicYear})`), {
      x: margin,
      y: y - 18,
      size: 15,
      font: fontBold,
      color: ink,
    });
    y -= 34;
  }

  page.drawLine({
    start: { x: margin, y },
    end: { x: A4_WIDTH_PT - margin, y },
    thickness: 1.5,
    color: navy,
  });
  y -= 20;

  const form = pdfDoc.getForm();
  const addTextField = (
    name: string,
    label: string,
    x: number,
    topY: number,
    width: number,
    height: number,
    multiline = false
  ) => {
    page.drawText(sanitizeForPdfWinAnsi(label), {
      x,
      y: topY - 10,
      size: 9.5,
      font: fontBold,
      color: navy,
    });
    const tf = form.createTextField(name);
    if (multiline) {
      tf.enableMultiline();
    }
    tf.addToPage(page, {
      x,
      y: topY - 14 - height,
      width,
      height,
      borderColor: border,
      borderWidth: 1,
      backgroundColor: fieldBg,
      textColor: ink,
      font: fontRegular,
    });
    tf.setFontSize(multiline ? 10 : 11);
  };

  const halfW = (contentW - 14) / 2;
  addTextField('escola', 'Unidade Escolar', margin, y, halfW, 24);
  addTextField('docente', 'Professor(a)', margin + halfW + 14, y, halfW, 24);
  y -= 50;

  addTextField('disciplina', 'Componente Curricular', margin, y, halfW, 24);
  addTextField('serie', 'Ano / Série', margin + halfW + 14, y, halfW, 24);
  y -= 50;

  addTextField('bimestre', 'Bimestre', margin, y, halfW, 24);
  addTextField('periodo_letivo', 'Período Letivo', margin + halfW + 14, y, halfW, 24);
  y -= 56;

  addTextField('resumo_conteudos', 'Conteúdos / Objetos de Conhecimento', margin, y, contentW, 130, true);
  y -= 156;

  addTextField('resumo_habilidades', 'Habilidades / Aprendizagens Essenciais', margin, y, contentW, 130, true);
  y -= 156;

  addTextField('resumo_objetivos', 'Objetivos e Metodologia', margin, y, contentW, 105, true);
  y -= 130;

  addTextField('resumo_avaliacoes', 'Critérios de Avaliação e Observações', margin, y, contentW, 85, true);

  const bytes = await pdfDoc.save();
  return new Blob([bytes], { type: 'application/pdf' });
}

function humanizeFieldName(name: string): string {
  return name
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * Inspects an uploaded PDF file using pdf-lib, returning page dimensions and interactive AcroForm fields.
 */
export async function inspectExistingPdf(
  buffer: ArrayBuffer,
  fileName: string
): Promise<InspectedPdfModel> {
  validatePdfFile(fileName, buffer.byteLength, buffer);
  const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const pages = pdfDoc.getPages().map((p, idx) => {
    const { width, height } = p.getSize();
    return { pageIndex: idx, widthPt: width, heightPt: height };
  });

  const formFields: InspectedPdfFormField[] = [];
  try {
    const form = pdfDoc.getForm();
    const fields = form.getFields();
    for (const field of fields) {
      const name = field.getName();
      const ctorName = field.constructor.name;
      const suggestedScalarKey =
        resolveScalarTagAlias(name) || detectScalarFieldFromLabel(name.replace(/[_-]+/g, ' ')) || null;

      if (ctorName === 'PDFTextField' || typeof (field as any).getText === 'function') {
        let val = '';
        try {
          val = (field as any).getText() || '';
        } catch {
          val = '';
        }
        formFields.push({
          name,
          label: humanizeFieldName(name),
          type: 'text',
          value: val,
          suggestedScalarKey,
        });
      } else if (ctorName === 'PDFCheckBox' || typeof (field as any).isChecked === 'function') {
        let checked = false;
        try {
          checked = Boolean((field as any).isChecked());
        } catch {
          checked = false;
        }
        formFields.push({
          name,
          label: humanizeFieldName(name),
          type: 'checkbox',
          value: checked ? 'Sim' : 'Não',
          checked,
          suggestedScalarKey: null,
        });
      } else if (ctorName === 'PDFDropdown' || typeof (field as any).getOptions === 'function') {
        let opts: string[] = [];
        let selected = '';
        try {
          opts = (field as any).getOptions() || [];
          const sel = (field as any).getSelected?.() || [];
          selected = Array.isArray(sel) ? sel[0] || '' : String(sel || '');
        } catch {
          // ignore unreadable dropdown
        }
        formFields.push({
          name,
          label: humanizeFieldName(name),
          type: 'dropdown',
          value: selected,
          options: opts,
          suggestedScalarKey,
        });
      }
    }
  } catch {
    // PDF has no AcroForm — completely normal for flat/scanned PDFs
  }

  return {
    fileName,
    fileSize: buffer.byteLength,
    pageCount: pages.length,
    pages,
    formFields,
  };
}

/**
 * Builds in-memory PDF bytes with AcroForm values applied and appearances regenerated
 * so pdfjs-dist renders filled fields visibly on the live editor canvas.
 */
export async function buildPreviewPdfBytesWithFormValues(
  buffer: ArrayBuffer,
  formValues: Record<string, string | boolean>
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  try {
    const form = doc.getForm();
    const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
    let touched = false;
    for (const [fieldName, rawValue] of Object.entries(formValues || {})) {
      try {
        const field = form.getField(fieldName);
        if (typeof (field as any).setText === 'function' && typeof rawValue === 'string') {
          (field as any).setText(sanitizeForPdfWinAnsi(rawValue));
          touched = true;
        } else if (typeof (field as any).check === 'function' && typeof rawValue === 'boolean') {
          if (rawValue) (field as any).check();
          else (field as any).uncheck();
          touched = true;
        } else if (typeof (field as any).select === 'function' && typeof rawValue === 'string' && rawValue) {
          (field as any).select(rawValue);
          touched = true;
        }
      } catch {
        // Ignore individual field mismatch
      }
    }
    if (touched) {
      form.updateFieldAppearances(fontRegular);
    }
  } catch {
    // Source PDF has no AcroForm
  }
  return doc.save();
}

/**
 * Applies AcroForm fills, page additions/deletions, whiteout replacements, text overlays,
 * and optional SEDUC-SP logo stamps directly onto an existing PDF and returns a downloadable Blob.
 */
export async function applyEditsToExistingPdf(
  buffer: ArrayBuffer,
  fileName: string,
  edits: PdfEditPayload
): Promise<PdfGenerationResult> {
  validatePdfFile(fileName, buffer.byteLength, buffer);
  const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });

  // 1. Apply AcroForm values on the source document before any page manipulations
  try {
    const form = srcDoc.getForm();
    const formFont = await srcDoc.embedFont(StandardFonts.Helvetica);
    for (const [fieldName, rawValue] of Object.entries(edits.formValues || {})) {
      try {
        const field = form.getField(fieldName);
        if (typeof (field as any).setText === 'function' && typeof rawValue === 'string') {
          (field as any).setText(sanitizeForPdfWinAnsi(rawValue));
        } else if (typeof (field as any).check === 'function' && typeof rawValue === 'boolean') {
          if (rawValue) (field as any).check();
          else (field as any).uncheck();
        } else if (typeof (field as any).select === 'function' && typeof rawValue === 'string' && rawValue) {
          (field as any).select(rawValue);
        }
      } catch {
        // Ignore individual field mismatch
      }
    }
    form.updateFieldAppearances(formFont);
  } catch {
    // No form in source PDF
  }

  let targetDoc = srcDoc;

  // 2. Apply page plan if pages were added, deleted, or reordered
  const hasCustomPagePlan = Boolean(edits.pagePlan && edits.pagePlan.length > 0);
  const originalCount = srcDoc.getPageCount();
  const isUnchangedOrder =
    !hasCustomPagePlan ||
    (edits.pagePlan!.length === originalCount &&
      edits.pagePlan!.every((item, idx) => item.kind === 'original' && item.sourceIndex === idx));

  if (!isUnchangedOrder && edits.pagePlan && edits.pagePlan.length > 0) {
    // Flatten form appearances into source before copying pages if form exists
    try {
      srcDoc.getForm().flatten();
    } catch {
      // ignore if no form or cannot flatten
    }
    const rebuilt = await PDFDocument.create();
    for (const entry of edits.pagePlan) {
      if (entry.kind === 'original') {
        if (entry.sourceIndex >= 0 && entry.sourceIndex < originalCount) {
          const [copied] = await rebuilt.copyPages(srcDoc, [entry.sourceIndex]);
          rebuilt.addPage(copied);
        }
      } else {
        const w = entry.orientation === 'landscape' ? A4_HEIGHT_PT : A4_WIDTH_PT;
        const h = entry.orientation === 'landscape' ? A4_WIDTH_PT : A4_HEIGHT_PT;
        rebuilt.addPage([w, h]);
      }
    }
    targetDoc = rebuilt;
  }

  const fontRegular = await targetDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await targetDoc.embedFont(StandardFonts.HelveticaBold);
  const logoImage =
    edits.logoOverlays && edits.logoOverlays.length > 0
      ? await tryEmbedSeducLogo(targetDoc)
      : null;

  const pages = targetDoc.getPages();

  // 3. Draw logo overlays
  if (logoImage && edits.logoOverlays) {
    for (const logo of edits.logoOverlays) {
      const p = pages[logo.pageIndex];
      if (!p) continue;
      const { width: pw, height: ph } = p.getSize();
      const drawW = Math.max(40, Math.min(pw * 0.6, logo.widthPct * pw));
      const drawH = (logoImage.height / logoImage.width) * drawW;
      const drawX = Math.max(0, Math.min(pw - drawW, logo.xPct * pw));
      const drawY = Math.max(0, ph - logo.yPct * ph - drawH);
      p.drawImage(logoImage, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });
    }
  }

  // 4. Draw text overlays (with optional opaque whiteout cover for editing existing PDF text)
  for (const ov of edits.textOverlays || []) {
    const p = pages[ov.pageIndex];
    if (!p) continue;
    const { width: pw, height: ph } = p.getSize();
    const font = ov.bold ? fontBold : fontRegular;
    const fSize = Math.max(8, Math.min(32, ov.fontSize || 11));
    const lineH = fSize * 1.32;
    const boxW = Math.max(48, Math.min(pw - 16, (ov.widthPct || 0.4) * pw));
    const x = Math.max(8, Math.min(pw - 24, ov.xPct * pw));
    const topY = ph - ov.yPct * ph;
    const lines = wrapPdfText(ov.text || '', font, fSize, boxW - 6);
    const totalH = Math.max(fSize + 8, lines.length * lineH + 6);

    if (ov.coverBackground) {
      p.drawRectangle({
        x: x - 3,
        y: Math.max(4, topY - totalH + 2),
        width: Math.min(boxW + 6, pw - x + 3),
        height: totalH + 2,
        color: rgb(1, 1, 1),
      });
    }

    const col = resolvePdfColor(ov.color);
    let drawY = topY - fSize;
    for (const ln of lines) {
      if (drawY < 8) break;
      if (ln) {
        p.drawText(ln, {
          x,
          y: drawY,
          size: fSize,
          font,
          color: col,
        });
      }
      drawY -= lineH;
    }
  }

  const outBytes = await targetDoc.save();
  const baseName = (fileName || 'documento.pdf').replace(/\.pdf$/i, '');
  const outName = edits.outputFileName || `${slugSafe(baseName)}_editado.pdf`;

  return {
    blob: new Blob([outBytes], { type: 'application/pdf' }),
    fileName: outName,
    pageCount: pages.length,
  };
}

/**
 * Helper to convert the current curriculum context into clean CustomPdfSection items
 * for the "Criar novo PDF" editor in 1 click.
 */
export function buildCustomSectionsFromContext(ctx: TemplatePlanContext): CustomPdfSection[] {
  const sections: CustomPdfSection[] = [];

  if (ctx.semanas.length > 0) {
    const weeklyBody = ctx.semanas
      .map(
        (w) =>
          `${w.semana} (${w.periodo}) - Aulas: ${w.aulas || '-'}\nConteúdos: ${w.conteudos || '-'}\nHabilidades: ${w.habilidades || '-'}\nObjetivos: ${w.objetivos || '-'}`
      )
      .join('\n\n');
    sections.push({
      id: 'sec-cronograma',
      heading: 'Cronograma Semanal de Aulas',
      body: weeklyBody,
    });
  }

  if (ctx.scalars.resumo_habilidades) {
    sections.push({
      id: 'sec-habilidades',
      heading: 'Habilidades e Aprendizagens Essenciais',
      body: ctx.scalars.resumo_habilidades,
    });
  }

  if (ctx.scalars.resumo_estrategias || ctx.scalars.resumo_avaliacoes) {
    sections.push({
      id: 'sec-metodologia',
      heading: 'Metodologia e Avaliação',
      body: [
        ctx.scalars.resumo_estrategias ? `Estratégias: ${ctx.scalars.resumo_estrategias}` : '',
        ctx.scalars.resumo_avaliacoes ? `Avaliação: ${ctx.scalars.resumo_avaliacoes}` : '',
        ctx.scalars.data_trabalhos ? `Entrega de Trabalhos: ${ctx.scalars.data_trabalhos}` : '',
        ctx.scalars.data_avaliacoes ? `Avaliações Bimestrais: ${ctx.scalars.data_avaliacoes}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    });
  }

  return sections;
}
