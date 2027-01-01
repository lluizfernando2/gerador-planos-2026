import * as XLSX from 'xlsx';
import { sanitizePreviewHtml } from '../../lib/sanitizePreviewHtml';
import { documentEngine } from './documentEngine';
import { generateLessonPlanPdfBlob } from '../pdf/pdfEngine';
import { AcademicYear, CurriculumItem, MarginSettings, PlanDisplayOptions, PlanFormat, WeekPlan } from '../../types';

export function sanitizeHtmlForExport(html: string): string {
  if (!html) return '';
  const replacedButtons = html
    .replace(
      /<button[^>]*class="[^"]*gemini-prompt-trigger[^"]*"[^>]*>[\s\S]*?<\/button>/gi,
      '<span style="float: right; font-size: 8.5pt; font-weight: bold; color: #166534; background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 2px 6px; border-radius: 4px;">🎁 Bônus: Prompt Gemini Incluído</span>'
    )
    .replace(
      /<button[^>]*data-week-idx="[^"]*"[^>]*>[\s\S]*?<\/button>/gi,
      '<span style="float: right; font-size: 8.5pt; font-weight: bold; color: #166534; background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 2px 6px; border-radius: 4px;">🎁 Bônus: Prompt Gemini Incluído</span>'
    );
  return sanitizePreviewHtml(replacedButtons);
}

export function getPlanFormatFileSlug(format: PlanFormat): string {
  if (format === 'ava-efape') return 'efape';
  if (format === 'campinas-leste-custom') return 'oficial_editavel';
  return 'oficial';
}

function slugSafeFilePart(text: string | undefined): string {
  if (!text) return '';
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/°/g, 'o')
    .replace(/º/g, 'o')
    .replace(/ª/g, 'a')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function buildPlanExportFileName(
  options: {
    academicYear?: AcademicYear;
    format: PlanFormat;
    componente?: string;
    serie?: string;
    bimestre?: string;
  },
  ext: 'docx' | 'doc' | 'html' | 'pdf'
): string {
  const year = options.academicYear || '2027';
  const parts = ['Plano_Ensino', year];
  const comp = slugSafeFilePart(options.componente);
  const serie = slugSafeFilePart(options.serie);
  if (comp) parts.push(comp);
  if (serie) parts.push(serie);
  parts.push(getPlanFormatFileSlug(options.format));
  return `${parts.join('_')}.${ext}`;
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    if (document.body.contains(link)) {
      document.body.removeChild(link);
    }
    URL.revokeObjectURL(url);
  }, 1000);
}

export function buildStandaloneHtmlDocument(
  cleanDocHtml: string,
  planFormat: PlanFormat,
  academicYear: AcademicYear = '2026',
  marginSettings?: MarginSettings
): string {
  const isEfape = planFormat === 'ava-efape';
  const m = marginSettings || { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 };
  const pad = `${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm`;
  const dynamicStyle = isEfape
    ? `
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
      body { font-family: Cambria, 'Cambria Math', Georgia, serif; background-color: #f1f5f9; margin: 0; padding: 32px; display: flex; justify-content: center; color: #000000; }
      .plano-page { background: white; width: 100%; max-width: 21cm; padding: ${pad}; box-shadow: 0 10px 25px rgba(0,0,0,0.1); font-size: 11pt; color: black; line-height: 1.35; }
      table { border-collapse: collapse; width: 100%; font-family: Cambria, 'Cambria Math', Georgia, serif; }
      table[style*="border: none"] td, table[style*="border:none"] td { border: none !important; }
      .weekly-plan-page { border: none !important; box-shadow: none !important; margin-bottom: 18pt !important; padding: 0 !important; background: transparent !important; max-width: 100% !important; }
      .no-print { display: none !important; }
    `
    : `
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
      body { font-family: Cambria, 'Cambria Math', Georgia, serif; background-color: #f1f5f9; margin: 0; padding: 32px; display: flex; justify-content: center; color: #000000; }
      .plano-page { background: white; width: 100%; max-width: 21cm; padding: ${pad}; box-shadow: 0 10px 25px rgba(0,0,0,0.1); font-size: 11pt; color: black; line-height: 1.2; }
      table { border-collapse: collapse; width: 100%; font-family: Cambria, 'Cambria Math', Georgia, serif; }
      table[style*="border: none"] td, table[style*="border:none"] td { border: none !important; }
      .no-print { display: none !important; }
    `;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Plano de Ensino ${academicYear}</title>
  <style>
    ${dynamicStyle}
    @page { size: A4 portrait; margin: 0; }
    @media print {
      body { background: white; margin: 0; padding: ${pad}; display: block; }
      .plano-page { box-shadow: none; max-width: 100%; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="plano-page">
    ${cleanDocHtml}
  </div>
</body>
</html>`;
}

export function buildPrintIframeHtml(
  cleanDocHtml: string,
  planFormat: PlanFormat,
  marginSettings: MarginSettings
): string {
  const isEfape = planFormat === 'ava-efape';
  const pad = `${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm`;
  const dynamicStyle = isEfape
    ? `
      @page { size: A4 portrait; margin: 0; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
      html, body { font-family: Cambria, 'Cambria Math', Georgia, serif; color: black; line-height: 1.35; font-size: 11pt; margin: 0; padding: ${pad}; background: white; }
      table { border-collapse: collapse; width: 100%; font-family: Cambria, 'Cambria Math', Georgia, serif; }
      table[style*="border: none"] td, table[style*="border:none"] td { border: none !important; }
      .weekly-plan-page { border: none !important; box-shadow: none !important; margin-bottom: 0 !important; padding: 0 !important; background: transparent !important; max-width: 100% !important; }
      .no-print { display: none !important; }
    `
    : `
      @page { size: A4 portrait; margin: 0; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
      html, body { font-family: Cambria, 'Cambria Math', Georgia, serif; color: black; line-height: 1.2; font-size: 11pt; margin: 0; padding: ${pad}; background: white; }
      table { border-collapse: collapse; width: 100%; font-family: Cambria, 'Cambria Math', Georgia, serif; }
      table[style*="border: none"] td, table[style*="border:none"] td { border: none !important; }
      .no-print { display: none !important; }
    `;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Imprimir Plano de Ensino</title>
  <style>${dynamicStyle}</style>
</head>
<body>${cleanDocHtml}</body>
</html>`;
}

export async function copyLockedTablesForGoogleDocs(
  generatedDocHtml: string,
  marginSettings: MarginSettings,
  planFormat?: PlanFormat
): Promise<void> {
  const cleanHtml = sanitizeHtmlForExport(generatedDocHtml);
  const isEfape = planFormat === 'ava-efape';
  const pad = `${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm`;

  const lockedDocumentHtml = `<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<style>
  @page WordSection1 { size: 21.0cm 29.7cm; mso-page-orientation: portrait; margin: ${pad}; mso-header-margin: 35.4pt; mso-footer-margin: 35.4pt; }
  div.WordSection1 { page: WordSection1; }
  body { font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; line-height: ${isEfape ? '1.35' : '1.2'}; color: #000000; background: #ffffff; }
  table { border-collapse: collapse; width: 100%; font-family: Cambria, 'Cambria Math', Georgia, serif; }
  table[style*="border: none"] td, table[style*="border:none"] td { border: none !important; }
  .weekly-plan-page { border: none !important; box-shadow: none !important; padding: 0 !important; background: transparent !important; }
  .no-print { display: none !important; }
</style>
</head>
<body>
<div class="WordSection1">${cleanHtml}</div>
</body>
</html>`;

  const parsedDoc = new DOMParser().parseFromString(cleanHtml, 'text/html');
  const plainText = parsedDoc.body?.textContent || '';
  if (navigator.clipboard && window.ClipboardItem) {
    const htmlBlob = new Blob([lockedDocumentHtml], { type: 'text/html' });
    const textBlob = new Blob([plainText], { type: 'text/plain' });
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': htmlBlob,
        'text/plain': textBlob,
      }),
    ]);
    return;
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(plainText);
    return;
  }

  throw new Error('Clipboard API indisponível.');
}

export async function downloadPlanDocument(options: {
  escola: string;
  diretoria?: string;
  docente: string;
  segmento: string;
  componente: string;
  serie: string;
  bimestre: string;
  semanas: WeekPlan[];
  trabalhosDate: string;
  avaliacoesDate: string;
  format: PlanFormat;
  margins: MarginSettings;
  academicYear?: AcademicYear;
  displayOptions?: PlanDisplayOptions;
}): Promise<'docx' | 'doc'> {
  const year = options.academicYear || '2026';
  try {
    const docxBlob = await documentEngine.generateNativeDocxBlob(options);
    triggerFileDownload(
      docxBlob,
      buildPlanExportFileName(
        {
          academicYear: year,
          format: options.format,
          componente: options.componente,
          serie: options.serie,
          bimestre: options.bimestre,
        },
        'docx'
      )
    );
    return 'docx';
  } catch (error) {
    console.error('[downloadPlanDocument] Fallback to legacy MSO DOC:', error);
    const legacyBlob = documentEngine.buildWordDownloadBlob(options);
    triggerFileDownload(
      legacyBlob,
      buildPlanExportFileName(
        {
          academicYear: year,
          format: options.format,
          componente: options.componente,
          serie: options.serie,
          bimestre: options.bimestre,
        },
        'doc'
      )
    );
    return 'doc';
  }
}

export async function downloadPlanPdf(options: {
  escola: string;
  diretoria?: string;
  docente: string;
  segmento: string;
  componente: string;
  serie: string;
  bimestre: string;
  semanas: WeekPlan[];
  trabalhosDate: string;
  avaliacoesDate: string;
  format: PlanFormat;
  margins: MarginSettings;
  academicYear?: AcademicYear;
  displayOptions?: PlanDisplayOptions;
}): Promise<number> {
  const result = await generateLessonPlanPdfBlob(options);
  triggerFileDownload(result.blob, result.fileName);
  return result.pageCount;
}

export function exportCurriculumToExcel(
  filteredItemsForExport: any[],
  items: CurriculumItem[],
  isExportDiversificada: boolean,
  currentExportSubject: string
): void {
  const dataToExport = filteredItemsForExport.length > 0 ? filteredItemsForExport : items;
  let headers: string[] = [];
  let rows: any[][] = [];

  if (filteredItemsForExport.length > 0 && isExportDiversificada) {
    const subject = currentExportSubject;
    if (subject === 'Projeto de Vida') {
      headers = ['Ano/Série', 'Bimestre', 'Aula', 'Dimensão', 'Atitude', 'Tema', 'Contexto', 'Habilidade', 'Prática', 'Questões Essenciais'];
      rows = dataToExport.map((item: any) => [
        item.ano, item.bimestre, item.aula, item.dimensao || '', item.atitude || '', item.tema || '',
        item.contexto || '', item.habilidade || '', item.pratica || '', item.questoes || '',
      ]);
    } else if (subject === 'Tecnologia e Inovação') {
      headers = ['Ano/Série', 'Bimestre', 'Semana', 'Aula Unidade', 'Aula Sala', 'Unidade', 'Título', 'Formato', 'Objetivo', 'Conteúdos', 'Habilidade Computação', 'Habilidade BNCC'];
      rows = dataToExport.map((item: any) => [
        item.ano, item.bimestre, item.semana || '', item.aulaUnidade || '', item.aulaSala || '',
        item.unidade || '', item.titulo || '', item.formato || '', item.objetivo || '', item.conteudos || '',
        item.habComputacaoCodigo && item.habComputacaoCodigo !== 'n/a' ? `${item.habComputacaoCodigo} - ${item.habComputacaoTexto}` : '',
        item.habBnccCodigo && item.habBnccCodigo !== 'n/a' ? `${item.habBnccCodigo} - ${item.habBnccTexto}` : '',
      ]);
    } else if (subject.startsWith('Orientação de Estudos')) {
      headers = ['Ano/Série', 'Bimestre', 'Semana', 'Aula', 'Título GPS', 'Gênero', 'Prática Linguagem', 'Eixo', 'Práticas Pedagógicas', 'Plataforma', 'Objetivos', 'Objetos Conhecimento', 'Indicações Literárias'];
      rows = dataToExport.map((item: any) => [
        item.ano, item.bimestre, item.semana || '', item.aula || '', item.tituloGps || '', item.genero || '',
        item.praticaLinguagem || '', item.eixo || '', item.praticasPedagogicas || '', item.plataforma || '',
        item.objetivos || '', item.objetosConhecimento || '', item.sugestoes ? item.sugestoes.join(' | ') : '',
      ]);
    } else if (subject === 'Educação Financeira') {
      headers = ['Ano/Série', 'Bimestre', 'Aula', 'Unidade Temática', 'Objeto Conhecimento', 'Título', 'Conteúdo', 'Objetivos', 'Habilidade Código', 'Habilidade Texto'];
      rows = dataToExport.map((item: any) => [
        item.ano, item.bimestre, item.aula || '', item.unidadeTematica || '', item.objetoConhecimento || '',
        item.titulo || '', item.conteudo || '', item.objetivos || '', item.habilidadeCodigo || '', item.habilidadeTexto || '',
      ]);
    } else {
      headers = ['Ano/Série', 'Bimestre', 'Aula', 'Título', 'Conteúdo', 'Objetivos', 'Habilidade', 'Aprendizagem'];
      rows = dataToExport.map((item: any) => [
        item.ano, item.bimestre, item.aula || '', item.titulo || '', item.conteudo || '',
        item.objetivos || '', item.habilidade || '', item.aprendizagem || '',
      ]);
    }
  } else {
    headers = ['Ano/Série', 'Bimestre', 'Aula', 'Título', 'Conteúdo', 'Objetivos', 'Habilidade', 'Aprendizagem Essencial'];
    rows = dataToExport.map((item: any) => [
      item.ano, item.bimestre, item.aula || '', item.titulo || '', item.conteudo || '',
      item.objetivos || '', item.habilidade || '', item.aprendizagem || '',
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const thinBorder = {
    top: { style: 'thin', color: { rgb: '000000' } },
    bottom: { style: 'thin', color: { rgb: '000000' } },
    left: { style: 'thin', color: { rgb: '000000' } },
    right: { style: 'thin', color: { rgb: '000000' } },
  };

  headers.forEach((_, c) => {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[cellRef]) {
      ws[cellRef].s = {
        font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '4472C4' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: thinBorder,
      };
    }
  });

  rows.forEach((row, r) => {
    row.forEach((_, c) => {
      const cellRef = XLSX.utils.encode_cell({ r: r + 1, c });
      if (ws[cellRef]) {
        ws[cellRef].s = {
          font: { name: 'Calibri', sz: 11, color: { rgb: '000000' } },
          alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
          border: thinBorder,
        };
      }
    });
  });

  ws['!cols'] = headers.map((h) => ({ wch: Math.max(16, h.length + 6) }));
  const lastCellRef = XLSX.utils.encode_cell({ r: rows.length, c: headers.length - 1 });
  ws['!autofilter'] = { ref: `A1:${lastCellRef}` };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Currículo Exportado');
  const prefix = filteredItemsForExport.length > 0 ? 'curriculo_filtrado' : 'curriculo_completo';
  const fileName = `${prefix}_${currentExportSubject.toLowerCase().replace(/[^a-z0-9]/g, '_')}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export function buildRecoveryWordDocHtml(rawHtmlContent: string, marginSettings: MarginSettings): string {
  const safeContent = sanitizePreviewHtml(rawHtmlContent);
  return `<html xmlns:v="urn:schemas-microsoft-com:vml"
      xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
      xmlns="http://www.w3.org/TR/REC-html40">
      <head>
          <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
          <meta name="ProgId" content="Word.Document">
          <title>Plano de Recuperacao Semestral</title>
          <style>
              @page WordSection1 { size: 29.7cm 21.0cm; mso-page-orientation: landscape; margin: ${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm; mso-header-margin: 35.4pt; mso-footer-margin: 35.4pt; }
              div.WordSection1 { page: WordSection1; }
              body, p, div, li, span, td { font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 11pt !important; line-height: 1.15 !important; color: #000000; }
              strong, b, th, thead td, .tableHeader, h1, h2, h3, h4 { font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 12pt !important; font-weight: bold !important; }
              table { table-layout: fixed !important; border-collapse: collapse !important; width: 100% !important; margin-bottom: 12pt !important; border: 1px solid #000000 !important; }
              th, thead td, .tableHeader { color: #FFFFFF !important; background-color: #4472C4 !important; text-align: center !important; border: 1px solid #000000 !important; padding: 4px 6px !important; }
              td, .tableCell { border: 1px solid #000000 !important; padding: 4px 6px !important; vertical-align: top; word-wrap: break-word !important; }
          </style>
      </head>
      <body><div class="WordSection1">${safeContent}</div></body></html>`;
}

export function buildRecoveryStandaloneHtml(rawHtmlContent: string, marginSettings: MarginSettings): string {
  const safeContent = sanitizePreviewHtml(rawHtmlContent);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Plano de Recuperação Semestral</title>
  <style>
    body { font-family: Cambria, 'Cambria Math', Georgia, serif; max-width: 29.7cm; margin: 1cm auto; padding: ${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm; border: 1px solid #ddd; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
    table { table-layout: fixed; border-collapse: collapse; width: 100%; margin-bottom: 12pt; border: 1px solid black; }
    th, td { border: 1px solid black; padding: 6px; text-align: left; word-wrap: break-word; }
  </style>
</head>
<body>${safeContent}</body>
</html>`;
}

export function buildRecoveryPrintHtml(rawHtmlContent: string, marginSettings: MarginSettings): string {
  const safeContent = sanitizePreviewHtml(rawHtmlContent);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Imprimir Plano de Recuperação</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { font-family: Cambria, 'Cambria Math', Georgia, serif; color: black; line-height: 1.2; font-size: 11pt; margin: 0; padding: ${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm; background: white; }
    p, td, li, span { font-size: 11pt !important; font-weight: normal !important; margin-top: 0; margin-bottom: 6pt; text-align: justify; line-height: 1.2; font-family: Cambria, 'Cambria Math', Georgia, serif !important; }
    strong, b, th, h1, h2, h3, h4 { font-size: 12pt !important; font-weight: bold !important; font-family: Cambria, 'Cambria Math', Georgia, serif !important; }
    table { table-layout: fixed !important; border-collapse: collapse !important; width: 100% !important; margin-bottom: 12pt !important; page-break-inside: avoid; border: 1px solid black !important; font-family: Cambria, 'Cambria Math', Georgia, serif !important; }
    td, th { border: 1pt solid black !important; padding: 5pt !important; vertical-align: top !important; word-wrap: break-word !important; overflow-wrap: break-word !important; word-break: break-word !important; font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 11pt !important; }
    .no-print { display: none !important; }
  </style>
</head>
<body>${safeContent}</body>
</html>`;
}
