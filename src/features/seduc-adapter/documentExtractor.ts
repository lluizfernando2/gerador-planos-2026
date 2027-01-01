import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { AcademicYear } from '../../types';
import {
  FUNDAMENTAL_DIVERSIFICADA_SUBJECTS,
  FUNDAMENTAL_FGB_SUBJECTS,
  MEDIO_DIVERSIFICADA_SUBJECTS,
  MEDIO_FGB_SUBJECTS,
  MEDIO_ITINERARIOS_SUBJECTS,
  MEDIO_TECNICO_SUBJECTS,
} from '../curriculum/subjectCatalog';
import {
  DetectedDocumentMetadata,
  ExtractedDocumentInfo,
  ExtractedPedagogicalContent,
  ExtractedSection,
  ExtractedSkill,
  ExtractedTable,
  SeducDocumentType,
} from './types';

export function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueStrings(items: string[], maxItems = 80): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 2) continue;
    const key = normalizeText(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function extractXmlTextFromRuns(xmlChunk: string): string {
  const withBreaks = xmlChunk
    .replace(/<w:(?:br|cr)[^>]*\/>/gi, '\n')
    .replace(/<w:tab[^>]*\/>/gi, '\t');
  const pieces: string[] = [];
  const tRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/gi;
  let match: RegExpExecArray | null;
  while ((match = tRegex.exec(withBreaks)) !== null) {
    pieces.push(decodeXmlEntities(match[1]));
  }
  return pieces.join('').replace(/[ \t]+/g, ' ').trim();
}

async function parseDocxBuffer(buffer: Buffer): Promise<{
  rawText: string;
  paragraphs: string[];
  tables: ExtractedTable[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  const zip = await JSZip.loadAsync(buffer);
  const xmlFiles = [
    'word/header1.xml',
    'word/header2.xml',
    'word/document.xml',
    'word/footer1.xml',
  ].filter((name) => Boolean(zip.file(name)));

  if (!zip.file('word/document.xml')) {
    throw new Error('Arquivo DOCX inválido: word/document.xml não encontrado.');
  }

  const paragraphs: string[] = [];
  const tables: ExtractedTable[] = [];

  for (const xmlPath of xmlFiles) {
    const file = zip.file(xmlPath);
    if (!file) continue;
    const xml = await file.async('string');

    // Extract tables first so we preserve tabular structure
    const tblRegex = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/gi;
    let tblMatch: RegExpExecArray | null;
    while ((tblMatch = tblRegex.exec(xml)) !== null) {
      const tblXml = tblMatch[0];
      const rows: string[][] = [];
      const trRegex = /<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/gi;
      let trMatch: RegExpExecArray | null;
      while ((trMatch = trRegex.exec(tblXml)) !== null) {
        const cells: string[] = [];
        const tcRegex = /<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/gi;
        let tcMatch: RegExpExecArray | null;
        while ((tcMatch = tcRegex.exec(trMatch[0])) !== null) {
          const cellParagraphs: string[] = [];
          const pRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/gi;
          let pMatch: RegExpExecArray | null;
          while ((pMatch = pRegex.exec(tcMatch[0])) !== null) {
            const pText = extractXmlTextFromRuns(pMatch[0]);
            if (pText) cellParagraphs.push(pText);
          }
          cells.push(cellParagraphs.join('\n').trim());
        }
        if (cells.some((c) => c.length > 0)) {
          rows.push(cells);
        }
      }

      if (rows.length > 0) {
        const headers = rows[0];
        const dataRows = rows.slice(1);
        tables.push({
          index: tables.length,
          headers,
          rows: dataRows,
        });
      }
    }

    // Extract all paragraphs in order (including table text for unified semantic search)
    const pRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/gi;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = pRegex.exec(xml)) !== null) {
      const text = extractXmlTextFromRuns(pMatch[0]);
      if (text) {
        paragraphs.push(text);
      }
    }
  }

  const rawText = paragraphs.join('\n');
  if (rawText.length === 0) {
    warnings.push('Nenhum texto extraível encontrado no arquivo DOCX (pode conter apenas imagens escaneadas).');
  }

  return { rawText, paragraphs, tables, warnings };
}

async function parsePdfBuffer(buffer: Buffer): Promise<{
  rawText: string;
  paragraphs: string[];
  tables: ExtractedTable[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  const pdfModule: any = await import('pdf-parse');
  let rawText = '';

  if (typeof pdfModule.PDFParse === 'function') {
    const parser = new pdfModule.PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      rawText = String(result?.text || '');
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => {});
      }
    }
  } else if (typeof pdfModule.default === 'function') {
    const result = await pdfModule.default(buffer);
    rawText = String(result?.text || '');
  } else if (typeof pdfModule === 'function') {
    const result = await pdfModule(buffer);
    rawText = String(result?.text || '');
  } else {
    throw new Error('API da biblioteca pdf-parse não reconhecida.');
  }

  const paragraphs = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    warnings.push('PDF sem camada de texto selecionável (possivelmente escaneado). Considere aplicar OCR antes da extração.');
  }

  return { rawText, paragraphs, tables: [], warnings };
}

function parseSpreadsheetBuffer(buffer: Buffer): {
  rawText: string;
  paragraphs: string[];
  tables: ExtractedTable[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
  });

  const tables: ExtractedTable[] = [];
  const paragraphs: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][];
    const cleanRows = matrix
      .map((row) => row.map((cell) => String(cell ?? '').replace(/\s+/g, ' ').trim()))
      .filter((row) => row.some((cell) => cell.length > 0));

    if (cleanRows.length === 0) continue;

    tables.push({
      index: tables.length,
      title: sheetName,
      headers: cleanRows[0],
      rows: cleanRows.slice(1),
    });

    paragraphs.push(`# Aba: ${sheetName}`);
    for (const row of cleanRows) {
      const nonEmpty = row.filter(Boolean);
      if (nonEmpty.length > 0) {
        paragraphs.push(nonEmpty.join(' | '));
      }
    }
  }

  if (tables.length === 0) {
    warnings.push('A planilha não contém linhas preenchidas.');
  }

  return { rawText: paragraphs.join('\n'), paragraphs, tables, warnings };
}

function parseHtmlText(html: string): {
  rawText: string;
  paragraphs: string[];
  tables: ExtractedTable[];
  warnings: string[];
} {
  const tables: ExtractedTable[] = [];
  const cleanedHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  const stripTags = (chunk: string) =>
    decodeXmlEntities(
      chunk
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/[ \t]+/g, ' ')
      .replace(/\n+/g, '\n')
      .trim();

  const tblRegex = /<table\b[^>]*>[\s\S]*?<\/table>/gi;
  let tblMatch: RegExpExecArray | null;
  while ((tblMatch = tblRegex.exec(cleanedHtml)) !== null) {
    const rows: string[][] = [];
    const trRegex = /<tr\b[^>]*>[\s\S]*?<\/tr>/gi;
    let trMatch: RegExpExecArray | null;
    while ((trMatch = trRegex.exec(tblMatch[0])) !== null) {
      const cells: string[] = [];
      const cellRegex = /<t[hd]\b[^>]*>[\s\S]*?<\/t[hd]>/gi;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRegex.exec(trMatch[0])) !== null) {
        cells.push(stripTags(cellMatch[0]));
      }
      if (cells.some(Boolean)) {
        rows.push(cells);
      }
    }
    if (rows.length > 0) {
      tables.push({
        index: tables.length,
        headers: rows[0],
        rows: rows.slice(1),
      });
    }
  }

  const rawText = stripTags(cleanedHtml);
  const paragraphs = rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return { rawText, paragraphs, tables, warnings: [] };
}

function parseMarkdownOrPlainText(text: string): {
  rawText: string;
  paragraphs: string[];
  tables: ExtractedTable[];
  warnings: string[];
} {
  const lines = text.split(/\r?\n/);
  const tables: ExtractedTable[] = [];
  const paragraphs: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parsedRows = tableLines
        .filter((line) => !/^\|[\s:|-]+\|$/.test(line))
        .map((line) =>
          line
            .split('|')
            .slice(1, -1)
            .map((cell) => cell.trim())
        );
      if (parsedRows.length > 0) {
        tables.push({
          index: tables.length,
          headers: parsedRows[0],
          rows: parsedRows.slice(1),
        });
      }
      tableLines.forEach((l) => paragraphs.push(l));
      continue;
    }

    if (trimmed) {
      paragraphs.push(trimmed);
    }
    i++;
  }

  return { rawText: text, paragraphs, tables, warnings: [] };
}

const KNOWN_SUBJECTS = uniqueStrings([
  ...FUNDAMENTAL_FGB_SUBJECTS.map((s) => s.id),
  ...FUNDAMENTAL_DIVERSIFICADA_SUBJECTS.map((s) => s.label),
  ...MEDIO_FGB_SUBJECTS.map((s) => s.id),
  ...MEDIO_DIVERSIFICADA_SUBJECTS.map((s) => s.label),
  ...MEDIO_ITINERARIOS_SUBJECTS.map((s) => s.id),
  ...MEDIO_TECNICO_SUBJECTS.map((s) => s.id),
]);

const SUBJECT_ALIASES: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\borientacao\s+de\s+estudos?\s*[-–—:]?\s*matematica\b/i, canonical: 'Orientação de Estudos - Matemática' },
  { pattern: /\borientacao\s+de\s+estudos?\s*[-–—:]?\s*(?:lingua\s+)?portugues(?:a)?\b/i, canonical: 'Orientação de Estudos - Português' },
  { pattern: /\bmatematica\s+aplicada\s+a\s+administracao\b/i, canonical: 'Matemática Aplicada à Administração' },
  { pattern: /\beducacao\s+financeira\b/i, canonical: 'Educação Financeira' },
  { pattern: /\bredacao\s+e\s+leitura\b/i, canonical: 'Redação e Leitura' },
  { pattern: /\bprojeto\s+de\s+vida\b/i, canonical: 'Projeto de Vida' },
  { pattern: /\btecnologia\s+e\s+inovacao\b/i, canonical: 'Tecnologia e Inovação' },
  { pattern: /\barte\s+e\s+midias\s+digitais\b/i, canonical: 'Arte e Mídias Digitais' },
  { pattern: /\blideranca\s+e\s+oratoria\b/i, canonical: 'Liderança e Oratória' },
  { pattern: /\baprofundamento\s+em\s+biologia\b/i, canonical: 'Aprofundamento em Biologia' },
  { pattern: /\baprofundamento\s+em\s+filosofia\b/i, canonical: 'Aprofundamento em Filosofia' },
  { pattern: /\baprofundamento\s+em\s+geografia\b/i, canonical: 'Aprofundamento em Geografia' },
  { pattern: /\baprofundamento\s+em\s+quimica\b/i, canonical: 'Aprofundamento em Química' },
  { pattern: /\baprofundamento\s+em\s+sociologia\b/i, canonical: 'Aprofundamento em Sociologia' },
  { pattern: /\bmarketing\s+estrategico\b/i, canonical: 'Marketing Estratégico' },
  { pattern: /\bgestao\s+financeira\s+e\s+contabilidade\b/i, canonical: 'Gestão Financeira e Contabilidade' },
  { pattern: /\bgestao\s+de\s+operacoes\b/i, canonical: 'Gestão de Operações' },
  { pattern: /\binovacao\s+e\s+desenvolvimento\s+de\s+negocios\b/i, canonical: 'Inovação e Desenvolvimento de Negócios' },
  { pattern: /\bcomunicacao\s+empresarial\b/i, canonical: 'Comunicação Empresarial' },
  { pattern: /\bintroducao\s+a\s+administracao\b/i, canonical: 'Introdução à Administração, Legislação e Pessoas' },
  { pattern: /\bempreendedorismo\b/i, canonical: 'Empreendedorismo' },
  { pattern: /\batualidades\b/i, canonical: 'Atualidades' },
  { pattern: /\beducacao\s+fisica\b|\bed\.?\s*fisica\b/i, canonical: 'Educação Física' },
  { pattern: /\blingua\s+portuguesa\b|\bportugues\b/i, canonical: 'Língua Portuguesa' },
  { pattern: /\blingua\s+inglesa\b|\bingles\b/i, canonical: 'Língua Inglesa' },
  { pattern: /\bmatematica\b/i, canonical: 'Matemática' },
  { pattern: /\bciencias(?:\s+da\s+natureza)?\b/i, canonical: 'Ciências' },
  { pattern: /\bgeografia\b/i, canonical: 'Geografia' },
  { pattern: /\bhistoria\b/i, canonical: 'História' },
  { pattern: /\bfisica\b/i, canonical: 'Física' },
  { pattern: /\bquimica\b/i, canonical: 'Química' },
  { pattern: /\bbiologia\b/i, canonical: 'Biologia' },
  { pattern: /\bfilosofia\b/i, canonical: 'Filosofia' },
  { pattern: /\bsociologia\b/i, canonical: 'Sociologia' },
  { pattern: /\barte(?:s)?\b/i, canonical: 'Arte' },
];

export function detectSubjectFromText(text: string): string | undefined {
  const norm = normalizeText(text);
  if (!norm) return undefined;

  // Priority 1: explicit label line like "Componente Curricular: Matemática"
  const labeledMatch = text.match(
    /(?:componente(?:\s+curricular)?|disciplina|mat[eé]ria)\s*[:\-–]\s*([^\n|;]{2,80})/i
  );
  if (labeledMatch) {
    const candidateNorm = normalizeText(labeledMatch[1]);
    for (const alias of SUBJECT_ALIASES) {
      if (alias.pattern.test(candidateNorm)) return alias.canonical;
    }
    for (const subject of KNOWN_SUBJECTS) {
      if (candidateNorm.includes(normalizeText(subject))) return subject;
    }
  }

  // Priority 2: infer from BNCC skill codes (e.g. EF08MA01 -> Matemática, EM13LP02 -> Língua Portuguesa)
  const codeMatch = text.match(/\b(?:EF\d{2}|EM13)(LP|MA|CI|GE|HI|LI|AR|EF|TE|MAT|LGG|CNT|CHS)\d{2,3}\b/i);
  if (codeMatch) {
    const area = codeMatch[1].toUpperCase();
    const mapByCode: Record<string, string> = {
      LP: 'Língua Portuguesa',
      MA: 'Matemática',
      MAT: 'Matemática',
      CI: 'Ciências',
      GE: 'Geografia',
      HI: 'História',
      LI: 'Língua Inglesa',
      AR: 'Arte',
      EF: 'Educação Física',
      TE: 'Tecnologia e Inovação',
    };
    if (mapByCode[area]) {
      // Check if an explicit subject name appears in the header too; if so prefer explicit
      const headerSlice = normalizeText(text.slice(0, 1200));
      for (const alias of SUBJECT_ALIASES) {
        if (alias.pattern.test(headerSlice)) return alias.canonical;
      }
      return mapByCode[area];
    }
  }

  // Priority 3: scan full document header/body
  const headText = normalizeText(text.slice(0, 2500));
  for (const alias of SUBJECT_ALIASES) {
    if (alias.pattern.test(headText)) return alias.canonical;
  }
  for (const alias of SUBJECT_ALIASES) {
    if (alias.pattern.test(norm)) return alias.canonical;
  }

  return undefined;
}

export function detectGradeFromText(text: string): string | undefined {
  const norm = normalizeText(text);

  // Explicit label line first
  const labeled = text.match(/(?:ano\s*\/\s*s[eé]rie|s[eé]rie\s*\/\s*ano|s[eé]rie|ano\s+escolar|turma)\s*[:\-–]\s*([^\n|;]{2,40})/i);
  const sources = labeled ? [labeled[1], text.slice(0, 2000), text] : [text.slice(0, 2000), text];

  for (const src of sources) {
    const s = normalizeText(src);
    const efMatch = s.match(/\b([6-9])\s*(?:o|º)?\s*ano\b/);
    if (efMatch) return `${efMatch[1]}º Ano`;

    const emMatch = s.match(/\b([1-3])\s*(?:a|ª|o|º)?\s*serie\b/);
    if (emMatch) return `${emMatch[1]}ª Série`;

    const emShort = s.match(/\b([1-3])\s*(?:a|ª|o|º)?\s*(?:em|ensino medio)\b/);
    if (emShort) return `${emShort[1]}ª Série`;
  }

  // Fallback from BNCC code (EF06..EF09)
  const efCode = norm.match(/\bef0([6-9])[a-z]{2}\d{2}\b/);
  if (efCode) return `${efCode[1]}º Ano`;

  return undefined;
}

export function detectBimesterFromText(text: string): string | undefined {
  const sources = [text.slice(0, 2000), text];
  for (const src of sources) {
    const s = normalizeText(src);
    const bimMatch = s.match(/\b([1-4])\s*(?:o|º)?\s*bimestre\b/);
    if (bimMatch) return `${bimMatch[1]}º Bimestre`;

    const wordBim = s.match(/\b(primeiro|segundo|terceiro|quarto)\s+bimestre\b/);
    if (wordBim) {
      const idxMap: Record<string, string> = {
        primeiro: '1º Bimestre',
        segundo: '2º Bimestre',
        terceiro: '3º Bimestre',
        quarto: '4º Bimestre',
      };
      return idxMap[wordBim[1]];
    }

    const semMatch = s.match(/\b([1-2])\s*(?:o|º)?\s*semestre\b/);
    if (semMatch) return `${semMatch[1]}º Semestre`;
  }
  return undefined;
}

function detectAcademicYear(text: string): AcademicYear | undefined {
  if (/\b2027\b/.test(text)) return '2027';
  if (/\b2026\b/.test(text)) return '2026';
  return undefined;
}

function detectHeaderField(text: string, tables: ExtractedTable[], labelRegex: RegExp): string | undefined {
  // Check inline "Label: Value"
  const lines = text.split(/\r?\n/);
  for (const line of lines.slice(0, 80)) {
    const match = line.match(labelRegex);
    if (match && match[1]) {
      const val = match[1].replace(/^[:\-–\s]+/, '').trim();
      if (val && !/^[_\-.\s/]+$/.test(val) && !/^\{\{.*\}\}$/.test(val) && val.length <= 140) {
        return val;
      }
    }
  }

  // Check tables where a cell is the label and the adjacent cell is the value
  for (const table of tables.slice(0, 3)) {
    const allRows = [table.headers, ...table.rows];
    for (const row of allRows) {
      for (let c = 0; c < row.length - 1; c++) {
        const cell = row[c] || '';
        const nextCell = (row[c + 1] || '').trim();
        if (labelRegex.test(`${cell}: X`) && nextCell && !/^[_\-.\s/]+$/.test(nextCell) && !/^\{\{.*\}\}$/.test(nextCell)) {
          return nextCell.slice(0, 140);
        }
      }
    }
  }
  return undefined;
}

export function detectSeducDocumentType(
  rawText: string,
  fileName: string
): {
  tipoDetectado: SeducDocumentType;
  confiancaDeteccao: 'alta' | 'media' | 'padrao';
  evidenciasTipo: string[];
} {
  const combined = normalizeText(`${fileName} ${rawText}`);
  const scores: Record<SeducDocumentType, { score: number; evidences: string[] }> = {
    'guia-aprendizagem': { score: 0, evidences: [] },
    recomposicao: { score: 0, evidences: [] },
    'guia-aprendizagem-pei': { score: 0, evidences: [] },
    'pei-colaborativo': { score: 0, evidences: [] },
  };

  const add = (type: SeducDocumentType, points: number, label: string, regex: RegExp) => {
    if (regex.test(combined)) {
      scores[type].score += points;
      scores[type].evidences.push(label);
    }
  };

  // Plano de Educação Individualizado / Colaborativo (PAEE / AEE / Inclusão)
  add('pei-colaborativo', 10, 'Título: Plano de Educação Individualizado / Colaborativo', /\bplano\s+de\s+educacao\s+individualizad|ensino\s+colaborativo|plano\s+educacional\s+individualizad|plano\s+de\s+atendimento\s+educacional\s+especializado\b/);
  add('pei-colaborativo', 5, 'Menção a PAEE / AEE / Educação Especial', /\bpaee\b|\baee\b|\beducacao\s+especial\b|\bpublico[\s-]alvo\s+da\s+educacao\s+especial\b/);
  add('pei-colaborativo', 4, 'Desenho Universal para Aprendizagem (DUA)', /\bdesenho\s+universal|\bdua\b|\btecnologia\s+assistiva\b|\bcaa\b/);
  add('pei-colaborativo', 4, 'Adequação/Flexibilização Curricular e Barreiras', /\badequacao\s+curricular|\bflexibilizacao\s+curricular|\bbarreiras\s+(?:pedagogicas|comunicacionais|atitudinais|arquitetonicas)\b/);
  add('pei-colaborativo', 3, 'LBI / Professor Especialista', /\blei\s+13\.?146|\blbi\b|\bprofessor\s+especialista\b|\bhiperfoco\b|\btea\b|\btdah\b/);

  // Guia de Aprendizagem (Específico para o PEI - Programa Ensino Integral)
  add('guia-aprendizagem-pei', 9, 'Guia de Aprendizagem + PEI', /\bguia\s+de\s+aprendizagem\b[\s\S]{0,120}\bpei\b|\bprograma\s+ensino\s+integral\b/);
  add('guia-aprendizagem-pei', 5, 'Premissas / Princípios do PEI', /\bpremissas\b|\bpedagogia\s+da\s+presenca\b|\bquatro\s+pilares|\b4\s+pilares|\bprotagonismo\s+juvenil\b|\beducacao\s+interdimensional\b/);
  add('guia-aprendizagem-pei', 4, 'Atividades Autodidáticas / Didático-Cooperativas / Complementares', /\batividades\s+autodidaticas\b|\bdidatico[\s-]cooperativas\b|\batividades\s+previas\b/);
  add('guia-aprendizagem-pei', 4, 'Componentes PEI (Tutoria, Clubes Juvenis, Eletivas, Nivelamento)', /\btutoria\b|\bclubes?\s+juvenis?\b|\beletivas?\b|\bnivelamento\b|\bexcelencia\s+em\s+gestao\b|\bcorresponsabilidade\b|\breplicabilidade\b/);

  // Plano de Recomposição / Recuperação Contínua
  add('recomposicao', 10, 'Título: Plano de Recomposição / Recuperação Contínua', /\bplano\s+de\s+recomposicao|\brecuperacao\s+continua|\brecuperacao\s+e\s+aprofundamento|\brecuperacao\s+semestral\b/);
  add('recomposicao', 5, 'Resolução SEDUC 42/2024 ou 140/2025 / SEI', /\bresolucao\s+seduc\s+42|\bsemana\s+de\s+estudos\s+intensivos|\bsei\b|\bprofessor\s+presente\b/);
  add('recomposicao', 4, 'Diagnóstico de Defasagem / Prova Paulista / Agrupamento Produtivo', /\bdefasagem|\blacunas\s+de\s+aprendizagem|\bprova\s+paulista|\breagrupamento\s+produtivo|\bhabilidades\s+em\s+defasagem|\bhabilidades\s+previas\b/);
  add('recomposicao', 3, 'Matriz Cognitiva / Recomposição', /\bmatriz\s+cognitiva|\bintervencao\s+pedagogica|\brecomposicao\s+das\s+aprendizagens\b/);

  // Guia de Aprendizagem (Regular)
  add('guia-aprendizagem', 8, 'Título: Guia de Aprendizagem', /\bguia\s+de\s+aprendizagem\b/);
  add('guia-aprendizagem', 3, 'Estrutura de Guia (Justificativa, Objetivos, Situações de Aprendizagem)', /\bjustificativa\s+da\s+unidade|\bsituacoes\s+de\s+aprendizagem|\bfontes\s+de\s+referencia\b/);
  add('guia-aprendizagem', 2, 'Temas Transversais / Valores / Critérios de Avaliação', /\btemas\s+transversais|\bcriterios\s+de\s+avaliacao|\bescopo[\s-]sequencia\b/);

  const ranked = (Object.entries(scores) as Array<[SeducDocumentType, { score: number; evidences: string[] }]>)
    .sort((a, b) => b[1].score - a[1].score);

  const [bestType, bestData] = ranked[0];
  const secondScore = ranked[1][1].score;

  // Distinguish PEI-Guia vs Regular Guia clearly
  if (bestData.score === 0) {
    return {
      tipoDetectado: 'guia-aprendizagem',
      confiancaDeteccao: 'padrao',
      evidenciasTipo: ['Nenhuma palavra-chave específica detectada; adotado Guia de Aprendizagem como padrão.'],
    };
  }

  const confidence: 'alta' | 'media' | 'padrao' =
    bestData.score >= 8 && bestData.score - secondScore >= 3
      ? 'alta'
      : bestData.score >= 4
      ? 'media'
      : 'padrao';

  return {
    tipoDetectado: bestType,
    confiancaDeteccao: confidence,
    evidenciasTipo: bestData.evidences,
  };
}

export function extractSkillsFromText(text: string): ExtractedSkill[] {
  const skills: ExtractedSkill[] = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/);

  // Matches BNCC / Currículo Paulista / Computação / AE codes
  const codePattern = /\b((?:EF\d{2}[A-Z]{2}\d{2,3}[A-Z]?)|(?:EM13[A-Z]{2,4}\d{2,3}[A-Z]?)|(?:AE\d{1,2}))\b/g;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    codePattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = codePattern.exec(line)) !== null) {
      const code = match[1].toUpperCase();
      if (seen.has(code)) continue;
      seen.add(code);

      // Extract description right after code on the same line
      const afterCode = line
        .slice(match.index + code.length)
        .replace(/^[\s)\]\-:—–.]+/, '')
        .trim();

      skills.push({
        code,
        description: afterCode.slice(0, 420),
        rawLine: line.slice(0, 480),
      });
    }
  }

  return skills;
}

const SECTION_HEADING_PATTERNS: Array<{ key: keyof ExtractedPedagogicalContent; regex: RegExp }> = [
  { key: 'justificativa', regex: /\bjustificativa|apresentacao\s+da\s+unidade|visao\s+geral\b/i },
  { key: 'objetivos', regex: /\bobjetivos?(?:\s+de\s+aprendizagem)?|aprendizagens?\s+essenciais?|taxonomia\s+de\s+bloom\b/i },
  { key: 'conteudos', regex: /\bconteudos?|objetos?\s+de\s+conhecimento|unidades?\s+tematicas?|temas?\s+e\s+conteudos?\b/i },
  { key: 'atividadesPrevias', regex: /\batividades?\s+previas?\b/i },
  { key: 'atividadesAutodidaticas', regex: /\batividades?\s+autodidaticas?\b/i },
  { key: 'atividadesCooperativas', regex: /\batividades?\s+didatico[\s-]cooperativas?|atividades?\s+cooperativas?\b/i },
  { key: 'atividadesComplementares', regex: /\batividades?\s+complementares?\b/i },
  { key: 'metodologias', regex: /\bmetodologias?|estrategias?\s+didaticas?|estrategias?\s+de\s+ensino|praticas?\s+pedagogicas?|situacoes?\s+de\s+aprendizagem\b/i },
  { key: 'avaliacao', regex: /\bavaliacao|criterios?\s+de\s+avaliacao|instrumentos?\s+avaliativos?\b/i },
  { key: 'recuperacao', regex: /\brecuperacao|recomposicao|nivelamento|intervencao\s+pedagogica|estudos?\s+intensivos?\b/i },
  { key: 'recursos', regex: /\brecursos?(?:\s+didaticos?|\s+pedagogicos?)?|materiais?\s+de\s+apoio\b/i },
  { key: 'referencias', regex: /\breferencias?|fontes?\s+de\s+referencia|bibliografia\b/i },
  { key: 'valoresETemasTransversais', regex: /\bvalores|temas?\s+transversais|principios?\s+e\s+valores\b/i },
  { key: 'competenciasSocioemocionais', regex: /\bcompetencias?\s+socioemocionais?|socioemocional\b/i },
  { key: 'premissasPei', regex: /\bpremissas|principios?\s+do\s+pei|pilares\s+da\s+educacao|protagonismo|tutoria|clubes?\s+juvenis?|eletivas?\b/i },
  { key: 'perfilEstudante', regex: /\bperfil\s+do\s+estudante|potencialidades|interesses\s+e\s+hiperfocos|historico\s+pedagogico\b/i },
  { key: 'barreirasIdentificadas', regex: /\bbarreiras|dificuldades\s+identificadas|necessidades\s+educacionais\b/i },
  { key: 'adequacoesCurriculares', regex: /\badequacoes?\s+curriculares?|flexibilizacoes?|adaptacoes?\s+curriculares?|desenho\s+universal|dua\b/i },
  { key: 'tecnologiaAssistiva', regex: /\btecnologia\s+assistiva|recursos?\s+de\s+acessibilidade|comunicacao\s+alternativa|caa\b/i },
  { key: 'articulacaoColaborativa', regex: /\barticulacao\s+colaborativa|ensino\s+colaborativo|rede\s+de\s+apoio|papel\s+do\s+paee|familia\b/i },
];

function extractSectionsAndPedagogical(
  paragraphs: string[],
  tables: ExtractedTable[],
  rawText: string
): { sections: ExtractedSection[]; pedagogical: ExtractedPedagogicalContent } {
  const pedagogical: ExtractedPedagogicalContent = {
    justificativa: [],
    objetivos: [],
    conteudos: [],
    habilidades: extractSkillsFromText(rawText),
    metodologias: [],
    atividadesPrevias: [],
    atividadesAutodidaticas: [],
    atividadesCooperativas: [],
    atividadesComplementares: [],
    avaliacao: [],
    recuperacao: [],
    recursos: [],
    referencias: [],
    valoresETemasTransversais: [],
    competenciasSocioemocionais: [],
    premissasPei: [],
    perfilEstudante: [],
    barreirasIdentificadas: [],
    adequacoesCurriculares: [],
    tecnologiaAssistiva: [],
    articulacaoColaborativa: [],
  };

  const sections: ExtractedSection[] = [];
  let currentSection: ExtractedSection | null = null;
  let currentPedagogicalKey: keyof ExtractedPedagogicalContent | null = null;

  const isLikelyHeading = (line: string): boolean => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length > 110) return false;
    if (/^#{1,6}\s+/.test(trimmed)) return true;
    if (/^\d+(?:\.\d+)*\s*[\-–—.)]\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(trimmed)) return true;
    if (trimmed.endsWith(':') && trimmed.length <= 75) return true;
    if (trimmed === trimmed.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{4,}/.test(trimmed) && trimmed.length <= 75) return true;
    return false;
  };

  const matchPedagogicalBucket = (heading: string): keyof ExtractedPedagogicalContent | null => {
    const normHeading = normalizeText(heading);
    for (const entry of SECTION_HEADING_PATTERNS) {
      if (entry.regex.test(normHeading)) {
        return entry.key;
      }
    }
    return null;
  };

  for (const rawLine of paragraphs) {
    const cleanLine = rawLine.replace(/^#{1,6}\s+/, '').trim();
    if (!cleanLine) continue;

    // Check inline "Heading: content"
    const inlineColon = cleanLine.match(/^([^:]{3,65}):\s+(.{4,})$/);
    if (inlineColon) {
      const possibleKey = matchPedagogicalBucket(inlineColon[1]);
      if (possibleKey && possibleKey !== 'habilidades') {
        (pedagogical[possibleKey] as string[]).push(inlineColon[2].trim());
        continue;
      }
    }

    if (isLikelyHeading(rawLine)) {
      const bucket = matchPedagogicalBucket(cleanLine);
      currentSection = {
        heading: cleanLine.replace(/:$/, ''),
        normalizedKey: bucket || normalizeText(cleanLine).replace(/\s+/g, '_'),
        content: '',
        items: [],
      };
      sections.push(currentSection);
      currentPedagogicalKey = bucket;
      continue;
    }

    if (currentSection) {
      currentSection.items.push(cleanLine);
      currentSection.content = currentSection.items.join('\n');
    }
    if (currentPedagogicalKey && currentPedagogicalKey !== 'habilidades') {
      (pedagogical[currentPedagogicalKey] as string[]).push(cleanLine);
    }
  }

  // Also mine table columns whose headers match pedagogical categories
  for (const table of tables) {
    table.headers.forEach((header, colIdx) => {
      const bucket = matchPedagogicalBucket(header);
      if (!bucket || bucket === 'habilidades') return;
      for (const row of table.rows) {
        const val = (row[colIdx] || '').trim();
        if (val && !/^[_\-.\s/]+$/.test(val) && !/^\{\{.*\}\}$/.test(val)) {
          (pedagogical[bucket] as string[]).push(val);
        }
      }
    });
  }

  // Deduplicate all string buckets
  (Object.keys(pedagogical) as Array<keyof ExtractedPedagogicalContent>).forEach((key) => {
    if (key !== 'habilidades') {
      (pedagogical[key] as string[]) = uniqueStrings(pedagogical[key] as string[], 30);
    }
  });

  return { sections, pedagogical };
}

function extractPlaceholders(rawText: string): string[] {
  const found: string[] = [];
  const tagRegex = /\{\{\s*([#/]?[a-zA-Z0-9_\u00C0-\u017F\s-]+?)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(rawText)) !== null) {
    found.push(`{{${match[1].trim()}}}`);
  }
  const bracketRegex = /\[(?:preencher|inserir|colocar|nome|escola|professor|turma|data)[^\]]*\]/gi;
  while ((match = bracketRegex.exec(rawText)) !== null) {
    found.push(match[0]);
  }
  return uniqueStrings(found, 100);
}

export function extractSeducInfoFromContent(
  content: {
    fileName: string;
    fileType: string;
    sourcePath?: string;
    rawText: string;
    paragraphs: string[];
    tables: ExtractedTable[];
    warnings?: string[];
  }
): ExtractedDocumentInfo {
  const { rawText, paragraphs, tables } = content;
  const warnings = [...(content.warnings || [])];

  const disciplina = detectSubjectFromText(rawText);
  const serie = detectGradeFromText(rawText);
  const bimestre = detectBimesterFromText(rawText);
  const anoLetivo = detectAcademicYear(rawText);

  const segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO' | undefined = serie
    ? /Série/i.test(serie)
      ? 'ENSINO MÉDIO'
      : 'ENSINO FUNDAMENTAL ANOS FINAIS'
    : /ensino\s+m[eé]dio/i.test(rawText)
    ? 'ENSINO MÉDIO'
    : /ensino\s+fundamental|anos\s+finais/i.test(rawText)
    ? 'ENSINO FUNDAMENTAL ANOS FINAIS'
    : undefined;

  const escola = detectHeaderField(
    rawText,
    tables,
    /^(?:unidade\s+escolar|escola(?:\s+estadual)?|e\.?\s*e\.?)\s*[:\-–]\s*(.+)/i
  );
  const diretoriaEnsino = detectHeaderField(
    rawText,
    tables,
    /(?:diretoria\s+de\s+ensino|d\.?\s*e\.?|regi[aã]o)\s*[:\-–]\s*(.+)/i
  );
  const docente = detectHeaderField(
    rawText,
    tables,
    /(?:docente|professor(?:\(a\)|a)?)\s*[:\-–]\s*(.+)/i
  );
  const turma = detectHeaderField(rawText, tables, /(?:turma(?:s)?)\s*[:\-–]\s*(.+)/i);
  const cargaHoraria = detectHeaderField(
    rawText,
    tables,
    /(?:carga\s+hor[aá]ria|aulas\s+previstas|total\s+de\s+aulas)\s*[:\-–]\s*(.+)/i
  );

  const typeDetection = detectSeducDocumentType(rawText, content.fileName);
  const { sections, pedagogical } = extractSectionsAndPedagogical(paragraphs, tables, rawText);
  const placeholdersFound = extractPlaceholders(rawText);

  const metadata: DetectedDocumentMetadata = {
    escola,
    diretoriaEnsino,
    docente,
    disciplina,
    serie,
    turma,
    segmento,
    bimestre,
    anoLetivo,
    cargaHoraria,
    ...typeDetection,
  };

  if (content.fileType !== 'catalog') {
    if (!disciplina) {
      warnings.push('Componente curricular não identificado automaticamente no documento; informe --disciplina.');
    }
    if (!serie) {
      warnings.push('Ano/Série não identificado automaticamente no documento; informe --serie.');
    }
  }

  return {
    sourcePath: content.sourcePath,
    fileName: content.fileName,
    fileType: content.fileType,
    charCount: rawText.length,
    rawText,
    paragraphs,
    tables,
    sections,
    placeholdersFound,
    metadata,
    pedagogical,
    warnings,
  };
}

export async function extractSeducDocumentFromFile(filePath: string): Promise<ExtractedDocumentInfo> {
  const absolutePath = path.resolve(filePath);
  const ext = path.extname(absolutePath).toLowerCase();
  const fileName = path.basename(absolutePath);
  const buffer = await fs.readFile(absolutePath);

  if (ext === '.docx') {
    const parsed = await parseDocxBuffer(buffer);
    return extractSeducInfoFromContent({
      sourcePath: absolutePath,
      fileName,
      fileType: 'docx',
      ...parsed,
    });
  }

  if (ext === '.pdf') {
    const parsed = await parsePdfBuffer(buffer);
    return extractSeducInfoFromContent({
      sourcePath: absolutePath,
      fileName,
      fileType: 'pdf',
      ...parsed,
    });
  }

  if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
    const parsed = parseSpreadsheetBuffer(buffer);
    return extractSeducInfoFromContent({
      sourcePath: absolutePath,
      fileName,
      fileType: ext.replace('.', ''),
      ...parsed,
    });
  }

  const text = buffer.toString('utf-8');

  if (ext === '.html' || ext === '.htm') {
    const parsed = parseHtmlText(text);
    return extractSeducInfoFromContent({
      sourcePath: absolutePath,
      fileName,
      fileType: 'html',
      ...parsed,
    });
  }

  if (ext === '.json') {
    let formatted = text;
    try {
      const obj = JSON.parse(text);
      formatted = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
    } catch {
      // keep raw
    }
    const parsed = parseMarkdownOrPlainText(formatted);
    return extractSeducInfoFromContent({
      sourcePath: absolutePath,
      fileName,
      fileType: 'json',
      ...parsed,
    });
  }

  // Default: .md, .txt or any plain text document
  const parsed = parseMarkdownOrPlainText(text);
  return extractSeducInfoFromContent({
    sourcePath: absolutePath,
    fileName,
    fileType: ext ? ext.replace('.', '') : 'txt',
    ...parsed,
  });
}

export function createEmptyExtraction(fileName = 'escopo-sequencia-oficial'): ExtractedDocumentInfo {
  return extractSeducInfoFromContent({
    fileName,
    fileType: 'catalog',
    rawText: '',
    paragraphs: [],
    tables: [],
    warnings: [],
  });
}
