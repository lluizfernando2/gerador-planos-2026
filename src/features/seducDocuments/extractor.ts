import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  analyzeLessonPriority,
  extractSkillCodes,
} from '../curriculum/prioritySkills';
import { normalizeFilter } from '../curriculum/subjectCatalog';
import { AcademicYear } from '../../types';
import {
  inferSegmentFromGrade,
  listScopeCatalog,
  normalizeBimesterInput,
  normalizeGradeInput,
} from './scopeCatalog';
import {
  ExtractedSourceDocument,
  SeducDocumentType,
  SUPPORTED_SEDUC_EXTENSIONS,
} from './types';

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function getFileExtension(fileName: string): string {
  const lower = (fileName || '').trim().toLowerCase();
  const dot = lower.lastIndexOf('.');
  return dot >= 0 ? lower.slice(dot) : '';
}

function extractTextFromWordXml(xml: string): { paragraphs: string[]; tables: string[][][] } {
  const paragraphs: string[] = [];
  const tables: string[][][] = [];

  // Extract tables
  const tblMatches = xml.matchAll(/<w:tbl\b[\s\S]*?<\/w:tbl>/g);
  for (const tblMatch of tblMatches) {
    const rows: string[][] = [];
    const trMatches = tblMatch[0].matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g);
    for (const trMatch of trMatches) {
      const cells: string[] = [];
      const tcMatches = trMatch[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g);
      for (const tcMatch of tcMatches) {
        const cellTexts: string[] = [];
        const pMatches = tcMatch[0].matchAll(/<w:p\b[\s\S]*?<\/w:p>/g);
        for (const pMatch of pMatches) {
          const runText = Array.from(pMatch[0].matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g))
            .map((m) => decodeXmlEntities(m[1]))
            .join('')
            .trim();
          if (runText) cellTexts.push(runText);
        }
        cells.push(cellTexts.join(' ').trim());
      }
      if (cells.some((c) => c.length > 0)) {
        rows.push(cells);
      }
    }
    if (rows.length > 0) {
      tables.push(rows);
    }
  }

  // Extract all paragraphs in order
  const allParagraphMatches = xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g);
  for (const pMatch of allParagraphMatches) {
    const line = Array.from(pMatch[0].matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g))
      .map((m) => decodeXmlEntities(m[1]))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (line) {
      paragraphs.push(line);
    }
  }

  return { paragraphs, tables };
}

async function extractFromDocx(buffer: ArrayBuffer): Promise<{ rawText: string; paragraphs: string[]; tables: string[][][] }> {
  const zip = await JSZip.loadAsync(buffer);
  const xmlPaths = Object.keys(zip.files)
    .filter((name) => /^word\/(?:document|header\d*|footer\d*)\.xml$/i.test(name))
    .sort((a, b) => {
      if (a.includes('document.xml')) return -1;
      if (b.includes('document.xml')) return 1;
      return a.localeCompare(b);
    });

  const paragraphs: string[] = [];
  const tables: string[][][] = [];

  for (const path of xmlPaths) {
    const xml = await zip.files[path].async('string');
    const extracted = extractTextFromWordXml(xml);
    paragraphs.push(...extracted.paragraphs);
    tables.push(...extracted.tables);
  }

  return {
    rawText: paragraphs.join('\n'),
    paragraphs,
    tables,
  };
}

function extractFromXlsx(buffer: ArrayBuffer): { rawText: string; paragraphs: string[]; tables: string[][][] } {
  const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  const paragraphs: string[] = [];
  const tables: string[][][] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' })
      .map((row) => row.map((cell) => String(cell ?? '').trim()))
      .filter((row) => row.some((c) => c.length > 0));
    if (rows.length === 0) continue;
    paragraphs.push(`Planilha: ${sheetName}`);
    tables.push(rows);
    for (const row of rows) {
      const joined = row.filter(Boolean).join(' | ');
      if (joined) paragraphs.push(joined);
    }
  }

  return {
    rawText: paragraphs.join('\n'),
    paragraphs,
    tables,
  };
}

async function extractFromPdf(
  buffer: ArrayBuffer,
  pdfJsModule?: any
): Promise<{ rawText: string; paragraphs: string[]; tables: string[][][] }> {
  const pdfjs = pdfJsModule || (await import('pdfjs-dist'));
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
  });
  const doc = await loadingTask.promise;
  const paragraphs: string[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const text = (tc.items || [])
      .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      paragraphs.push(text);
    }
  }

  return {
    rawText: paragraphs.join('\n\n'),
    paragraphs,
    tables: [],
  };
}

function extractFromHtml(buffer: ArrayBuffer): { rawText: string; paragraphs: string[]; tables: string[][][] } {
  const html = new TextDecoder('utf-8').decode(new Uint8Array(buffer));
  const tables: string[][][] = [];

  // Extract basic table data before stripping tags
  const tblMatches = html.matchAll(/<table\b[\s\S]*?<\/table>/gi);
  for (const tbl of tblMatches) {
    const rows: string[][] = [];
    const trMatches = tbl[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi);
    for (const tr of trMatches) {
      const cells = Array.from(tr[0].matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)).map((m) =>
        decodeXmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      );
      if (cells.some(Boolean)) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }

  const cleaned = decodeXmlEntities(
    html
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '')
      .replace(/<\s*(?:br|\/p|\/div|\/li|\/tr|\/h[1-6])\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  );

  const paragraphs = cleaned
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);

  return {
    rawText: paragraphs.join('\n'),
    paragraphs,
    tables,
  };
}

function extractFromPlainText(buffer: ArrayBuffer): { rawText: string; paragraphs: string[]; tables: string[][][] } {
  const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer));
  const paragraphs = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    rawText: text.trim(),
    paragraphs,
    tables: [],
  };
}

const TYPE_KEYWORD_WEIGHTS: Record<SeducDocumentType, Array<[RegExp, number]>> = {
  'pei-colaborativo': [
    [/\bpaee\b/gi, 6],
    [/plano\s+(?:de\s+educa[cç][aã]o\s+|educacional\s+)individualizado/gi, 8],
    [/pei\s+colaborativo/gi, 8],
    [/educa[cç][aã]o\s+especial/gi, 5],
    [/atendimento\s+educacional\s+especializado|\baee\b/gi, 5],
    [/flexibiliza[cç][aã]o\s+curricular/gi, 5],
    [/tecnologia\s+assistiva/gi, 5],
    [/barreiras?\s+(?:identificadas|pedag[oó]gicas|comunicacionais|atitudinais)/gi, 4],
    [/desenho\s+universal|\bdua\b/gi, 4],
    [/\btea\b|\btdah\b|defici[eê]ncia/gi, 3],
  ],
  recomposicao: [
    [/recomposi[cç][aã]o/gi, 7],
    [/recupera[cç][aã]o\s+(?:semestral|intensiva|da\s+aprendizagem)/gi, 6],
    [/defasagem/gi, 5],
    [/resolu[cç][aã]o\s+seduc\s*42/gi, 7],
    [/semana\s+de\s+estudos\s+intensivos|\bsei\b/gi, 5],
    [/nivelamento/gi, 4],
    [/matriz\s+cognitiva/gi, 6],
    [/grupo\s+1\s*:/gi, 4],
  ],
  'guia-aprendizagem-pei': [
    [/guia\s+de\s+aprendizagem/gi, 8],
    [/atividades?\s+autodid[aá]ticas?/gi, 6],
    [/did[aá]tico[-\s]cooperativas?/gi, 6],
    [/atividades?\s+pr[eé]vias?/gi, 5],
    [/temas?\s+transversais?/gi, 4],
    [/escola\s+de\s+tempo\s+integral|programa\s+ensino\s+integral/gi, 5],
    [/justificativa\s+da\s+unidade/gi, 5],
    [/premissas/gi, 3],
  ],
  'plano-ensino-seduc': [
    [/plano\s+de\s+ensino/gi, 7],
    [/plano\s+de\s+aula/gi, 5],
    [/taxonomia\s+de\s+bloom/gi, 6],
    [/aprendizagem\s+essencial|\bae\d+\b/gi, 4],
    [/cronograma\s+semanal/gi, 5],
    [/escopo[-\s]sequ[eê]ncia/gi, 4],
    [/estrat[eé]gia\s+de\s+verifica[cç][aã]o|parada\s+intencional/gi, 5],
  ],
};

function detectType(text: string, fileName: string): { type: SeducDocumentType; confidence: 'alta' | 'media' | 'baixa' } {
  const combined = `${fileName}\n${text}`;
  const scores: Record<SeducDocumentType, number> = {
    'guia-aprendizagem-pei': 0,
    recomposicao: 0,
    'pei-colaborativo': 0,
    'plano-ensino-seduc': 0,
  };

  for (const type of Object.keys(TYPE_KEYWORD_WEIGHTS) as SeducDocumentType[]) {
    for (const [regex, weight] of TYPE_KEYWORD_WEIGHTS[type]) {
      const matches = combined.match(regex);
      if (matches) {
        scores[type] += Math.min(3, matches.length) * weight;
      }
    }
  }

  const ordered = (Object.entries(scores) as Array<[SeducDocumentType, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const [bestType, bestScore] = ordered[0];
  if (bestScore >= 10) return { type: bestType, confidence: 'alta' };
  if (bestScore >= 4) return { type: bestType, confidence: 'media' };
  return { type: 'plano-ensino-seduc', confidence: 'baixa' };
}

function detectSubject(text: string, fileName: string): string | null {
  const combined = normalizeFilter(`${fileName} ${text.slice(0, 4000)}`);
  const catalog = listScopeCatalog();
  const uniqueSubjects = Array.from(new Set(catalog.map((c) => c.subject))).sort(
    (a, b) => b.length - a.length
  );

  for (const subj of uniqueSubjects) {
    const normSubj = normalizeFilter(subj);
    if (normSubj.length >= 4 && combined.includes(normSubj)) {
      return subj;
    }
  }

  // Fallback short aliases
  if (/\bportugues\b/.test(combined)) return 'Língua Portuguesa';
  if (/\bmatematica\b/.test(combined)) return 'Matemática';
  if (/\bciencias\b/.test(combined)) return 'Ciências';
  if (/\bhistoria\b/.test(combined)) return 'História';
  if (/\bgeografia\b/.test(combined)) return 'Geografia';
  if (/\bingles\b/.test(combined)) return 'Língua Inglesa';
  if (/\bbio(?:logia)?\b/.test(combined)) return 'Biologia';
  if (/\bfisica\b/.test(combined)) return 'Física';
  if (/\bquimica\b/.test(combined)) return 'Química';
  if (/\bfilosofia\b/.test(combined)) return 'Filosofia';
  if (/\bsociologia\b/.test(combined)) return 'Sociologia';
  if (/\beducacao\s*fisica\b/.test(combined)) return 'Educação Física';
  if (/\barte\b/.test(combined)) return 'Arte';
  return null;
}

function detectGrade(text: string, fileName: string): string | null {
  const combined = `${fileName}\n${text.slice(0, 3500)}`;
  const matchEF = combined.match(/\b([6-9])\s*[ºo°]\s*ano\b/i);
  if (matchEF) return normalizeGradeInput(`${matchEF[1]}º Ano`);

  const matchEM = combined.match(/\b([1-3])\s*[ªa°]\s*s[eé]rie\b/i);
  if (matchEM) return normalizeGradeInput(`${matchEM[1]}ª Série`);

  const matchEMAlt = combined.match(/\b([1-3])\s*[ªa°]?\s*em\b/i);
  if (matchEMAlt) return normalizeGradeInput(`${matchEMAlt[1]}ª Série`);

  return null;
}

function detectBimester(text: string, fileName: string): string | null {
  const combined = `${fileName}\n${text.slice(0, 3500)}`;
  const match = combined.match(/\b([1-4])\s*[ºo°]?\s*bim(?:estre)?\b/i);
  if (match) return normalizeBimesterInput(match[1]);
  return null;
}

function detectYear(text: string, fileName: string): AcademicYear | null {
  const combined = `${fileName}\n${text.slice(0, 3500)}`;
  if (/\b2027\b/.test(combined)) return '2027';
  if (/\b2026\b/.test(combined)) return '2026';
  return null;
}

function detectLabelValue(text: string, pattern: RegExp): string | null {
  const m = text.match(pattern);
  if (!m || !m[1]) return null;
  const cleaned = m[1].replace(/\s+/g, ' ').trim();
  return cleaned.length >= 3 && cleaned.length <= 120 ? cleaned : null;
}

function detectBarriers(text: string): string[] {
  const barriersMatch = text.match(/barreiras?\s*(?:identificadas|pedag[oó]gicas)?\s*[:\-]\s*([^\n]{5,300})/i);
  if (!barriersMatch) return [];
  return barriersMatch[1]
    .split(/[;•|]+/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 3)
    .slice(0, 8);
}

export async function extractAndAnalyzeDocument(params: {
  fileName: string;
  buffer: ArrayBuffer;
  pdfJsModule?: any;
}): Promise<ExtractedSourceDocument> {
  const { fileName, buffer, pdfJsModule } = params;
  const extension = getFileExtension(fileName);

  if (!SUPPORTED_SEDUC_EXTENSIONS.includes(extension)) {
    throw new Error(
      `Formato "${extension || 'desconhecido'}" não suportado. Use: ${SUPPORTED_SEDUC_EXTENSIONS.join(', ')}.`
    );
  }

  let extracted: { rawText: string; paragraphs: string[]; tables: string[][][] };
  if (extension === '.docx') {
    extracted = await extractFromDocx(buffer);
  } else if (extension === '.xlsx') {
    extracted = extractFromXlsx(buffer);
  } else if (extension === '.pdf') {
    extracted = await extractFromPdf(buffer, pdfJsModule);
  } else if (extension === '.html' || extension === '.htm') {
    extracted = extractFromHtml(buffer);
  } else {
    extracted = extractFromPlainText(buffer);
  }

  const rawText = extracted.rawText.trim();
  const wordCount = rawText ? rawText.split(/\s+/).filter(Boolean).length : 0;
  const detectedTypeResult = detectType(rawText, fileName);
  const detectedSubject = detectSubject(rawText, fileName);
  const detectedGrade = detectGrade(rawText, fileName);
  const detectedBimester = detectBimester(rawText, fileName);
  const detectedYear = detectYear(rawText, fileName);
  const detectedSchool = detectLabelValue(rawText, /(?:unidade\s+escolar|escola)\s*[:\-]\s*([^\n|]{3,100})/i);
  const detectedTeacher = detectLabelValue(rawText, /(?:docente|professor(?:a)?(?:\s+regente)?)\s*[:\-]\s*([^\n|]{3,100})/i);
  const detectedSkillCodes = extractSkillCodes(rawText);
  const detectedSegment = inferSegmentFromGrade(detectedGrade || undefined);

  const priorityCodeSet = new Set<string>();
  for (const code of detectedSkillCodes) {
    const info = analyzeLessonPriority(
      { habilidade: code, disciplina: detectedSubject || undefined },
      detectedSegment,
      detectedSubject || undefined
    );
    if (info) {
      info.codes.forEach((c) => priorityCodeSet.add(c));
    }
  }

  return {
    fileName,
    extension,
    rawText,
    paragraphs: extracted.paragraphs,
    tables: extracted.tables,
    wordCount,
    detectedType: detectedTypeResult.type,
    detectedTypeConfidence: detectedTypeResult.confidence,
    detectedSubject,
    detectedGrade,
    detectedBimester,
    detectedYear,
    detectedSchool,
    detectedTeacher,
    detectedSkillCodes,
    detectedPriorityCodes: Array.from(priorityCodeSet),
    detectedBarriers: detectBarriers(rawText),
  };
}
