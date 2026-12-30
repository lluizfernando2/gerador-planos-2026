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
  academicYear: AcademicYear = '2026'
): string {
  const isEfape = planFormat === 'ava-efape';
  const dynamicStyle = isEfape
    ? `
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { font-family: Arial, Helvetica, sans-serif; background-color: #f1f5f9; margin: 0; padding: 40px; display: flex; justify-content: center; }
      .plano-page { background: white; width: 100%; max-width: 1100px; padding: 1.27cm; box-shadow: 0 10px 25px rgba(0,0,0,0.1); box-sizing: border-box; font-size: 11pt; color: black; line-height: 1.45; }
      p { margin-top: 0; margin-bottom: 6pt; text-align: justify; line-height: 1.45; }
      ul { margin-top: 0; margin-bottom: 0; padding-left: 15pt; }
      li { margin-bottom: 3pt; text-align: justify; line-height: 1.45; }
      table { border-collapse: collapse; width: 100%; margin-bottom: 15pt; font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.45; }
      td { padding: 6pt; vertical-align: top; word-wrap: break-word; text-align: justify; font-family: Arial, Helvetica, sans-serif; }
      .weekly-plan-page { border: none !important; box-shadow: none !important; margin-bottom: 0 !important; padding: 0 !important; background: transparent !important; }
      .no-print { display: none !important; }
    `
    : `
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { font-family: Cambria, 'Cambria Math', Georgia, serif; background-color: #f1f5f9; margin: 0; padding: 40px; display: flex; justify-content: center; }
      .plano-page { background: white; width: 100%; max-width: 1100px; padding: 1.27cm; box-shadow: 0 10px 25px rgba(0,0,0,0.1); box-sizing: border-box; font-size: 12pt; color: black; line-height: 1.15; }
      p { margin-top: 0; margin-bottom: 6pt; text-align: justify; line-height: 1.15; }
      ul { margin-top: 0; margin-bottom: 0; padding-left: 15pt; }
      li { margin-bottom: 3pt; text-align: justify; line-height: 1.15; }
      table { table-layout: fixed; border-collapse: collapse; width: 100%; margin-bottom: 15pt; font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 12pt; line-height: 1.15; }
      td { border: 1pt solid black; padding: 5pt; vertical-align: top; word-wrap: break-word; text-align: justify; font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 12pt; line-height: 1.15; }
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
      body { background: white; margin: 0; padding: 1.27cm; display: block; }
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
  const dynamicStyle = isEfape
    ? `
      @page { size: A4 landscape; margin: 0; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      html, body { font-family: Cambria, 'Cambria Math', Georgia, serif; color: black; line-height: 1.35; font-size: 11pt; margin: 0; padding: ${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm; background: white; }
      p, td, li, span { font-size: 11pt !important; font-weight: normal !important; margin-top: 0; margin-bottom: 6pt; text-align: justify; line-height: 1.35; }
      strong, b, th, h1, h2, h3, h4 { font-size: 12pt !important; font-weight: bold !important; }
      ul { margin-top: 0; margin-bottom: 0; padding-left: 15pt; }
      li { margin-bottom: 3pt; text-align: justify; line-height: 1.35; }
      table { table-layout: fixed !important; border-collapse: collapse !important; width: 100% !important; margin-bottom: 12pt !important; page-break-inside: avoid; font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 11pt !important; line-height: 1.35 !important; border: 1px solid black !important; }
      td { border: 1pt solid black !important; padding: 5pt !important; vertical-align: top !important; word-wrap: break-word !important; overflow-wrap: break-word !important; word-break: break-word !important; text-align: justify !important; font-family: Cambria, 'Cambria Math', Georgia, serif !important; }
      .weekly-plan-page { border: none !important; box-shadow: none !important; margin-bottom: 0 !important; padding: 0 !important; background: transparent !important; max-width: 100% !important; }
      .no-print { display: none !important; }
    `
    : `
      @page { size: A4 landscape; margin: 0; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      html, body { font-family: Cambria, 'Cambria Math', Georgia, serif; color: black; line-height: 1.2; font-size: 11pt; margin: 0; padding: ${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm; background: white; }
      p, td, li, span { font-size: 11pt !important; font-weight: normal !important; margin-top: 0; margin-bottom: 6pt; text-align: justify; line-height: 1.2; }
      strong, b, th, h1, h2, h3, h4 { font-size: 12pt !important; font-weight: bold !important; }
      ul { margin-top: 0; margin-bottom: 0; padding-left: 15pt; }
      li { margin-bottom: 3pt; text-align: justify; line-height: 1.2; }
      table { table-layout: fixed !important; border-collapse: collapse !important; width: 100% !important; margin-bottom: 12pt !important; page-break-inside: avoid; font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 11pt !important; line-height: 1.2 !important; border: 1px solid black !important; }
      td { border: 1pt solid black !important; padding: 5pt !important; vertical-align: top !important; word-wrap: break-word !important; overflow-wrap: break-word !important; word-break: break-word !important; text-align: justify !important; font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 11pt !important; line-height: 1.2 !important; }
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
  marginSettings: MarginSettings
): Promise<void> {
  const cleanHtml = sanitizeHtmlForExport(generatedDocHtml);
  const parsedDoc = new DOMParser().parseFromString(cleanHtml, 'text/html');
  const allTables = Array.from(parsedDoc.body.querySelectorAll('table'));

  const headerTableIndex = allTables.findIndex((t) =>
    t.textContent?.toLowerCase().includes('plano de aula semanal')
  );

  let targetTables: HTMLTableElement[] = [];
  if (headerTableIndex !== -1) {
    targetTables = allTables.slice(headerTableIndex + 1).filter((t) => {
      const txt = t.textContent?.toLowerCase() || '';
      return !txt.includes('referências') && !txt.includes('bloom, b. s.');
    }) as HTMLTableElement[];
  } else {
    const allElements = Array.from(parsedDoc.body.querySelectorAll('*'));
    const headerElem = allElements.find(
      (el) => el.children.length === 0 && el.textContent?.toLowerCase().includes('plano de aula semanal')
    );
    if (headerElem) {
      targetTables = allTables.filter(
        (t) =>
          (headerElem.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          !t.textContent?.toLowerCase().includes('referências')
      ) as HTMLTableElement[];
    }
  }

  if (targetTables.length === 0) {
    targetTables = allTables;
  }

  const tablesContainer = document.createElement('div');
  targetTables.forEach((t) => {
    const cloned = document.importNode(t, true) as HTMLTableElement;
    cloned.setAttribute(
      'style',
      'table-layout: fixed !important; mso-table-layout-alt: fixed !important; border-collapse: collapse !important; width: 100% !important; margin-top: 0pt !important; margin-bottom: 12pt !important; padding: 0pt !important; border: 1px solid #000000 !important; mso-table-lspace: 0pt !important; mso-table-rspace: 0pt !important; mso-padding-alt: 0pt 0pt 0pt 0pt !important;'
    );
    cloned.setAttribute('width', '100%');
    cloned.setAttribute('border', '1');
    cloned.setAttribute('cellpadding', '0');
    cloned.setAttribute('cellspacing', '0');

    cloned.querySelectorAll('p, div, li, span').forEach((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.style.marginTop = '0pt';
      htmlEl.style.marginBottom = '0pt';
      htmlEl.style.paddingLeft = '0pt';
      htmlEl.style.paddingRight = '0pt';
      htmlEl.style.textIndent = '0pt';
      htmlEl.style.lineHeight = '1.0';
      htmlEl.style.fontFamily = "Calibri, 'Segoe UI', Arial, sans-serif";
      htmlEl.style.fontSize = '11pt';
    });

    cloned.querySelectorAll('th, td').forEach((cell) => {
      const htmlCell = cell as HTMLElement;
      htmlCell.style.border = '1px solid #000000';
      htmlCell.style.padding = '4px 6px';
      htmlCell.style.fontFamily = "Calibri, 'Segoe UI', Arial, sans-serif";
      htmlCell.style.fontSize = '11pt';
      htmlCell.style.wordBreak = 'break-word';
      htmlCell.style.overflowWrap = 'break-word';
      htmlCell.style.wordWrap = 'break-word';
      htmlCell.style.marginTop = '0pt';
      htmlCell.style.marginBottom = '0pt';
    });

    tablesContainer.appendChild(cloned);
  });

  const tablesCleanHtml = tablesContainer.innerHTML.replace(/>\s+</g, '><').trim();
  const lockedDocumentHtml = `<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<style>
  @page WordSection1 { size: 29.7cm 21.0cm; mso-page-orientation: landscape; margin: ${marginSettings.top}cm ${marginSettings.right}cm ${marginSettings.bottom}cm ${marginSettings.left}cm; mso-header-margin: 35.4pt; mso-footer-margin: 35.4pt; }
  div.WordSection1 { page: WordSection1; }
  body, p, div, li, span, td { font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 11pt !important; font-weight: normal !important; line-height: 1.15 !important; color: #000000; margin-top: 0pt !important; margin-bottom: 0pt !important; }
  strong, b, th, thead td, .tableHeader, h1, h2, h3, h4 { font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 12pt !important; font-weight: bold !important; }
  table { table-layout: fixed !important; border-collapse: collapse !important; width: 100% !important; margin-bottom: 12pt !important; border: 1px solid #000000 !important; }
  th, thead td, .tableHeader { font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 12pt !important; font-weight: bold !important; color: #FFFFFF !important; background-color: #4472C4 !important; text-align: center !important; border: 1px solid #000000 !important; padding: 4px 6px !important; }
  td, .tableCell { font-family: Cambria, 'Cambria Math', Georgia, serif !important; font-size: 11pt !important; color: #000000 !important; border: 1px solid #000000 !important; padding: 4px 6px !important; vertical-align: top !important; word-wrap: break-word !important; }
</style>
</head>
<body>
<div class="WordSection1">${tablesCleanHtml}</div>
</body>
</html>`;

  const plainText = tablesContainer.textContent || '';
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
    triggerFileDownload(docxBlob, `Plano_Ensino_${year}_${options.format}.docx`);
    return 'docx';
  } catch (error) {
    console.error('[downloadPlanDocument] Fallback to legacy MSO DOC:', error);
    const legacyBlob = documentEngine.buildWordDownloadBlob(options);
    triggerFileDownload(legacyBlob, `Plano_Ensino_${year}_${options.format}.doc`);
    return 'doc';
  }
}

export async function downloadPlanPdf(options: {
  escola: string;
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
