#!/usr/bin/env tsx
/**
 * Extrator posicional de precisão para os Guias do Currículo Priorizado 2027 (SEDUC-SP)
 *
 * Usa `pdfjs-dist` para ler texto com coordenadas (x, y) E linhas vetoriais horizontais
 * das bordas das tabelas (`OPS.constructPath`), garantindo segmentação exata das linhas
 * de Escopo-Sequência e dos blocos de AE do Farol da Prova Paulista.
 *
 * Uso:
 *   npm run extract:2027 -- --input-dir /tmp/seduc-2027-pdfs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type {
  CurriculumItem,
  FarolAprendizagemItem,
  FarolConteudoAvaliado,
  FarolPaulistaBimester,
} from '../src/types';

interface TextAtom {
  x: number;
  y: number;
  w: number;
  h: number;
  str: string;
}

interface PdfTargetConfig {
  fileName: string;
  disciplina: string;
  segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  exportVar?: string;
  outputFile?: string;
  idPrefix?: string;
  commentHeader?: string;
}

const PDF_TARGETS: PdfTargetConfig[] = [
  // Os 4 datasets 2027 FGB que faltavam no projeto
  {
    fileName: 'Historia_EM_2027.pdf',
    disciplina: 'História',
    segmento: 'ENSINO MÉDIO',
    exportVar: 'historiaEM2027Data',
    outputFile: 'src/data/historiaEM2027Data.ts',
    idPrefix: 'HistoriaEM2027',
    commentHeader: 'Guia do Currículo Priorizado - História - Ensino Médio - 2027 (SEDUC-SP)',
  },
  {
    fileName: 'Geografia_EM_2027.pdf',
    disciplina: 'Geografia',
    segmento: 'ENSINO MÉDIO',
    exportVar: 'geografiaEM2027Data',
    outputFile: 'src/data/geografiaEM2027Data.ts',
    idPrefix: 'GeografiaEM2027',
    commentHeader: 'Guia do Currículo Priorizado - Geografia - Ensino Médio - 2027 (SEDUC-SP)',
  },
  {
    fileName: 'Arte_EF_2027.pdf',
    disciplina: 'Arte',
    segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
    exportVar: 'arteEF2027Data',
    outputFile: 'src/data/arteEF2027Data.ts',
    idPrefix: 'ArteEF2027',
    commentHeader: 'Guia do Currículo Priorizado - Arte - Ensino Fundamental Anos Finais - 2027 (SEDUC-SP)',
  },
  {
    fileName: 'Ingles_EF_2027.pdf',
    disciplina: 'Língua Inglesa',
    segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
    exportVar: 'inglesEF2027Data',
    outputFile: 'src/data/inglesEF2027Data.ts',
    idPrefix: 'LinguaInglesaEF2027',
    commentHeader: 'Guia do Currículo Priorizado - Língua Inglesa - Ensino Fundamental Anos Finais - 2027 (SEDUC-SP)',
  },
  // Demais PDFs 2027 FGB para extração do Farol da Prova Paulista
  { fileName: 'Arte_EM_2027.pdf', disciplina: 'Arte', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Ingles_EM_2027.pdf', disciplina: 'Língua Inglesa', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Historia_EF_2027.pdf', disciplina: 'História', segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' },
  { fileName: 'Geografia_EF_2027.pdf', disciplina: 'Geografia', segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' },
  { fileName: 'EducacaoFisica_EM_2027.pdf', disciplina: 'Educação Física', segmento: 'ENSINO MÉDIO' },
  { fileName: 'EducacaoFisica_EF_2027.pdf', disciplina: 'Educação Física', segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' },
  { fileName: 'Sociologia_EM_2027.pdf', disciplina: 'Sociologia', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Quimica_EM_2027.pdf', disciplina: 'Química', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Fisica_EM_2027.pdf', disciplina: 'Física', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Filosofia_EM_2027.pdf', disciplina: 'Filosofia', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Biologia_EM_2027.pdf', disciplina: 'Biologia', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Ciencias_EF_2027.pdf', disciplina: 'Ciências', segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' },
  { fileName: 'Matematica_EM_2027.pdf', disciplina: 'Matemática', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Matematica_EF_2027.pdf', disciplina: 'Matemática', segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' },
  { fileName: 'Portugues_EM_2027.pdf', disciplina: 'Língua Portuguesa', segmento: 'ENSINO MÉDIO' },
  { fileName: 'Portugues_EF_2027.pdf', disciplina: 'Língua Portuguesa', segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' },
];

function slugifyIdPart(val: string): string {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function normalizeGradeLabel(raw: string): string | null {
  const s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const ef = s.match(/([6-9])\s*[ºo°]?\s*ano/);
  if (ef) return `${ef[1]}º Ano`;
  const em = s.match(/([1-3])\s*[ªao°º]?\s*serie/);
  if (em) return `${em[1]}ª Série`;
  return null;
}

function normalizeBimesterLabel(raw: string): string | null {
  const s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const m = s.match(/([1-4])\s*[ºo°]?\s*bimestre/);
  if (m) return `${m[1]}º Bimestre`;
  return null;
}

function cleanTextLine(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([a-záéíóúâêôãõç])- ([a-záéíóúâêôãõç])/gi, '$1-$2')
    .trim();
}

function groupAtomsIntoLines(atoms: TextAtom[], yTol = 4.5): string[] {
  if (atoms.length === 0) return [];
  const sorted = [...atoms].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Array<{ y: number; items: TextAtom[] }> = [];

  for (const atom of sorted) {
    const existing = rows.find((r) => Math.abs(r.y - atom.y) <= yTol);
    if (existing) {
      existing.items.push(atom);
    } else {
      rows.push({ y: atom.y, items: [atom] });
    }
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) => {
      const ordered = r.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevRight: number | null = null;
      for (const it of ordered) {
        if (prevRight !== null && it.x - prevRight > 1.5 && !line.endsWith(' ') && !it.str.startsWith(' ')) {
          line += ' ';
        }
        line += it.str;
        prevRight = it.x + (it.w || 0);
      }
      return cleanTextLine(line);
    })
    .filter(Boolean);
}

function joinWrappedParagraph(lines: string[], asBullets = false): string {
  if (lines.length === 0) return '';
  if (!asBullets) {
    return cleanTextLine(lines.join(' ')).replace(/(\w)-\s+(\w)/g, '$1$2');
  }

  const bullets: string[] = [];
  let current = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const isNewBullet = /^[-–—•▪●]\s*/.test(line);
    const cleaned = line.replace(/^[-–—•▪●]\s*/, '').trim();

    if (isNewBullet) {
      if (current) bullets.push(cleanTextLine(current));
      current = cleaned;
    } else if (!current) {
      current = cleaned;
    } else {
      current += current.endsWith('-') ? cleaned : ` ${cleaned}`;
    }
  }
  if (current) bullets.push(cleanTextLine(current));

  return bullets
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => `• ${b}`)
    .join('\n');
}

function parseAulasNumbers(aulasStr: string): number[] {
  const nums = new Set<number>();
  const s = aulasStr
    .replace(/[–—]/g, ' a ')
    .replace(/\s+a\s+/gi, ' a ')
    .replace(/\s+e\s+/gi, ', ');

  const rangeRegex = /(\d+)\s+a\s+(\d+)/g;
  let m: RegExpExecArray | null;
  let stripped = s;
  while ((m = rangeRegex.exec(s)) !== null) {
    const start = parseInt(m[1], 10);
    const end = parseInt(m[2], 10);
    if (start <= end && end - start <= 40) {
      for (let n = start; n <= end; n++) nums.add(n);
    }
  }
  stripped = stripped.replace(rangeRegex, ' ');

  const singleMatches = stripped.match(/\d+/g);
  if (singleMatches) {
    for (const sm of singleMatches) {
      const n = parseInt(sm, 10);
      if (n > 0 && n <= 200) nums.add(n);
    }
  }

  return Array.from(nums).sort((a, b) => a - b);
}

async function getPageAtoms(page: any): Promise<TextAtom[]> {
  const tc = await page.getTextContent();
  const atoms: TextAtom[] = [];
  for (const it of tc.items as any[]) {
    if (!it || typeof it.str !== 'string') continue;
    const str = it.str.replace(/\u00a0/g, ' ');
    if (!str.trim()) continue;
    atoms.push({
      x: it.transform[4],
      y: it.transform[5],
      w: it.width || 0,
      h: it.height || 0,
      str: str.trim(),
    });
  }
  return atoms;
}

function applyCtm(m: number[], x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function mulCtm(a: number[], b: number[]): number[] {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

async function getTableBorders(
  page: any,
  pageWidth = 960,
  pageHeight = 540
): Promise<{ hYs: number[]; vXs: number[] }> {
  const ops = await page.getOperatorList();
  const OPS = (pdfjsLib as any).OPS;
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const ys: number[] = [];
  const xs: number[] = [];

  const checkSeg = (x1: number, y1: number, x2: number, y2: number) => {
    if (Math.abs(y1 - y2) < 1.5 && Math.abs(x2 - x1) >= 400) {
      if (y1 > 8 && y1 < pageHeight - 8) ys.push(y1);
    }
    if (Math.abs(x1 - x2) < 1.5 && Math.abs(y2 - y1) >= 120) {
      if (x1 > 10 && x1 < pageWidth - 10) xs.push(x1);
    }
  };

  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === OPS.save) {
      stack.push([...ctm]);
    } else if (fn === OPS.restore) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (fn === OPS.transform) {
      ctm = mulCtm(ctm, args);
    } else if (fn === OPS.constructPath) {
      const pathArr = args[1]?.[0];
      if (!pathArr) continue;
      let j = 0;
      let cx = 0;
      let cy = 0;
      let sx = 0;
      let sy = 0;
      while (j < pathArr.length) {
        const cmd = pathArr[j++];
        if (cmd === 0) {
          sx = cx = pathArr[j++];
          sy = cy = pathArr[j++];
        } else if (cmd === 1) {
          const nx = pathArr[j++];
          const ny = pathArr[j++];
          const [x1, y1] = applyCtm(ctm, cx, cy);
          const [x2, y2] = applyCtm(ctm, nx, ny);
          checkSeg(x1, y1, x2, y2);
          cx = nx;
          cy = ny;
        } else if (cmd === 2) {
          j += 6;
        } else if (cmd === 3) {
          const [x1, y1] = applyCtm(ctm, cx, cy);
          const [x2, y2] = applyCtm(ctm, sx, sy);
          checkSeg(x1, y1, x2, y2);
          cx = sx;
          cy = sy;
        } else {
          break;
        }
      }
    }
  }

  const dedupe = (arr: number[], desc = false) => {
    const sorted = arr.sort((a, b) => (desc ? b - a : a - b));
    const merged: number[] = [];
    for (const v of sorted) {
      if (merged.length === 0 || Math.abs(merged[merged.length - 1] - v) > 3.5) {
        merged.push(v);
      } else {
        merged[merged.length - 1] = (merged[merged.length - 1] + v) / 2;
      }
    }
    return merged;
  };

  return { hYs: dedupe(ys, true), vXs: dedupe(xs, false) };
}

interface EscopoColumns {
  aulaMaxX: number;
  conteudoMinX: number;
  objetivosMinX: number;
  habilidadesMinX: number;
  aeMinX: number;
}

function calibrateEscopoColumns(
  matchedHeaderAtoms: TextAtom[],
  bodyAtoms: TextAtom[],
  vXs: number[]
): EscopoColumns {
  // Ideal: PDF has 5 interior vertical borders separating the 6 columns
  const inner = vXs.filter((x) => x > 32 && x < 930);
  if (inner.length === 5) {
    return {
      aulaMaxX: inner[0],
      conteudoMinX: inner[1],
      objetivosMinX: inner[2],
      habilidadesMinX: inner[3],
      aeMinX: inner[4],
    };
  }

  // Fallback: detect exact column starts using the widest pure vertical whitespace gutter
  // between adjacent columns on this page (zero text bleed!)
  const findHeaderX = (regex: RegExp, fallback: number): number => {
    const found = matchedHeaderAtoms.find((a) => regex.test(a.str));
    return found ? found.x : fallback;
  };

  const aulaMaxX = inner.find((x) => x > 35 && x < 60) ?? 50;

  // Skill codes & AE prefixes give exact anchors for the two rightmost columns
  const skillCodeXs = bodyAtoms
    .filter((a) => /^(?:EF\d{2}[A-Z]{2}\d{2,3}[A-Z]?|EM13[A-Z]{2,4}\d{2,3}[A-Z]?)$/i.test(a.str))
    .map((a) => a.x)
    .sort((a, b) => a - b);
  const aeStartXs = bodyAtoms
    .filter((a) => /^AE\d+/i.test(a.str) && a.x > 480)
    .map((a) => a.x)
    .sort((a, b) => a - b);

  const contHeaderX = findHeaderX(/^conte[uú]do$/i, 225);
  const objHeaderX = findHeaderX(/^objetivos/i, 411);
  const habHeaderX = findHeaderX(/^habilidades/i, 648);
  const aeHeaderX = findHeaderX(/^aprendizagem/i, 771);

  const nearestBorder = (approx: number, tol = 28): number | null => {
    let best: number | null = null;
    let bestDist = tol;
    for (const x of inner) {
      const d = Math.abs(x - approx);
      if (d < bestDist) {
        bestDist = d;
        best = x;
      }
    }
    return best;
  };

  const habilidadesMinX =
    nearestBorder(skillCodeXs.length > 0 ? skillCodeXs[0] - 10 : habHeaderX - 28, 30) ??
    (skillCodeXs.length > 0 ? skillCodeXs[0] - 10 : Math.max(460, habHeaderX - 28));
  const aeMinX =
    nearestBorder(aeStartXs.length > 0 ? aeStartXs[0] - 6 : aeHeaderX - 55, 30) ??
    (aeStartXs.length > 0 ? aeStartXs[0] - 6 : Math.max(habilidadesMinX + 55, aeHeaderX - 55));

  // Build 1px occupancy mask from body atoms strictly left of Habilidades to locate exact column gaps
  const maskLen = Math.ceil(habilidadesMinX);
  const occupied = new Uint8Array(maskLen);
  for (const a of bodyAtoms) {
    if (a.x < aulaMaxX || a.x >= habilidadesMinX - 2) continue;
    // Ignore very short trailing punctuation or stray wide spans
    const start = Math.max(0, Math.floor(a.x));
    const end = Math.min(maskLen - 1, Math.ceil(a.x + Math.max(2, a.w || 4)));
    for (let x = start; x <= end; x++) occupied[x] = 1;
  }

  // Find the cleanest gap (lowest occupancy, preferring longest pure empty run) inside [lo, hi]
  const findColumnCut = (lo: number, hi: number, fallback: number): number => {
    const start = Math.max(Math.floor(aulaMaxX) + 5, Math.floor(lo));
    const end = Math.min(maskLen - 2, Math.floor(hi));
    let bestStart = -1;
    let bestLen = 0;
    let curStart = -1;
    for (let x = start; x <= end; x++) {
      if (occupied[x] === 0) {
        if (curStart === -1) curStart = x;
      } else if (curStart !== -1) {
        const len = x - curStart;
        if (len > bestLen) {
          bestLen = len;
          bestStart = curStart;
        }
        curStart = -1;
      }
    }
    if (curStart !== -1 && end - curStart + 1 > bestLen) {
      bestLen = end - curStart + 1;
      bestStart = curStart;
    }
    if (bestStart !== -1 && bestLen >= 4) {
      return bestStart + bestLen - 1;
    }
    return fallback;
  };

  // Search for Title|Content gap in [115, min(200, contHeaderX)] and Content|Obj gap in [245, objHeaderX + 15]
  const contFallback = Math.max(125, contHeaderX - 55);
  const objFallback = Math.max(contFallback + 85, objHeaderX - 50);

  const contCutRaw = findColumnCut(110, Math.min(205, contHeaderX + 5), contFallback);
  const objCutRaw = findColumnCut(Math.max(contCutRaw + 65, 220), Math.min(habilidadesMinX - 80, objHeaderX + 20), objFallback);

  return {
    aulaMaxX: nearestBorder(aulaMaxX, 15) ?? aulaMaxX,
    conteudoMinX: nearestBorder(contCutRaw, 22) ?? contCutRaw,
    objetivosMinX: nearestBorder(objCutRaw, 22) ?? objCutRaw,
    habilidadesMinX,
    aeMinX,
  };
}

function extractEscopoFromPage(
  atoms: TextAtom[],
  bordersY: number[],
  vXs: number[],
  headerHeight: number,
  config: PdfTargetConfig
): { ano: string; bimestre: string; rows: CurriculumItem[] } | null {
  const topAtoms = atoms.filter((a) => a.y > headerHeight - 115);
  const topText = groupAtomsIntoLines(topAtoms, 6).join(' ');
  const normalizedTop = topText.replace(/\s*-\s*/g, '-');
  if (!/escopo[\s-]*sequ[eê]ncia/i.test(normalizedTop)) return null;

  const headerZoneAtoms = atoms.filter((a) => a.y >= headerHeight - 145 && a.y <= headerHeight - 98);
  const headerLine = groupAtomsIntoLines(headerZoneAtoms, 6).join(' ');
  if (!/aula/i.test(headerLine) || !/habilidad/i.test(headerLine)) return null;

  const matchedHeaderAtoms = headerZoneAtoms.filter((a) =>
    /^(?:aula|conte[uú]do|objetivos|de|aprendizagem|habilidades|essencial)$/i.test(a.str)
  );
  const headerRowY =
    matchedHeaderAtoms.length > 0
      ? Math.max(...matchedHeaderAtoms.map((a) => a.y))
      : Math.max(...headerZoneAtoms.map((a) => a.y));

  // Keep only atoms strictly belonging to the table header row
  const exactHeaderRowAtoms = matchedHeaderAtoms.filter((a) => Math.abs(a.y - headerRowY) <= 10);

  // Normalize superscripts like "1 a Série" -> "1ª Série", "1 º Bimestre" -> "1º Bimestre"
  const compactHeader = topText
    .replace(/\b([1-3])\s+a\s+s[eé]rie/gi, '$1ª Série')
    .replace(/\b([6-9])\s+[ºo°]\s+ano/gi, '$1º Ano')
    .replace(/\b([1-4])\s+[ºo°]\s+bimestre/gi, '$1º Bimestre');

  const ano = normalizeGradeLabel(compactHeader);
  const bimestre = normalizeBimesterLabel(compactHeader);
  if (!ano || !bimestre) return null;

  // Locate header bottom border strictly below the header row baseline
  const dataBorders = bordersY.filter((y) => y < headerRowY - 3).sort((a, b) => b - a);
  const tableTopY = dataBorders.length > 0 ? dataBorders[0] : headerRowY - 12;

  const bodyAtoms = atoms.filter((a) => a.y < tableTopY + 1);
  const cols = calibrateEscopoColumns(exactHeaderRowAtoms, bodyAtoms, vXs);

  // Lesson number markers (strictly integers in leftmost column)
  const lessonMarkers = atoms
    .filter((a) => a.x < cols.aulaMaxX && a.y < tableTopY + 1 && /^\d{1,3}$/.test(a.str))
    .sort((a, b) => b.y - a.y);

  if (lessonMarkers.length === 0) return null;

  // Determine exact row [yBottom, yTop] bounds for each lesson marker
  interface RowBand {
    aulaNum: number;
    yTop: number;
    yBottom: number;
  }

  const bands: RowBand[] = [];
  if (dataBorders.length >= lessonMarkers.length + 1) {
    for (const marker of lessonMarkers) {
      let yTop = tableTopY;
      let yBottom = 0;
      for (let i = 0; i < dataBorders.length - 1; i++) {
        const hi = dataBorders[i];
        const lo = dataBorders[i + 1];
        if (marker.y <= hi + 2 && marker.y >= lo - 2) {
          yTop = hi;
          yBottom = lo;
          break;
        }
      }
      if (yBottom === 0) {
        yTop = dataBorders[0];
        yBottom = dataBorders[dataBorders.length - 1];
      }
      const existing = bands.find((b) => Math.abs(b.yTop - yTop) < 3 && Math.abs(b.yBottom - yBottom) < 3);
      if (!existing) {
        bands.push({ aulaNum: parseInt(marker.str, 10), yTop, yBottom });
      }
    }
  } else {
    for (let i = 0; i < lessonMarkers.length; i++) {
      const m = lessonMarkers[i];
      const yTop = i === 0 ? tableTopY : (lessonMarkers[i - 1].y + m.y) / 2;
      const yBottom = i === lessonMarkers.length - 1 ? 15 : (m.y + lessonMarkers[i + 1].y) / 2;
      bands.push({ aulaNum: parseInt(m.str, 10), yTop, yBottom });
    }
  }

  const tableBottomY = Math.min(...bands.map((b) => b.yBottom)) - 2;
  const tableAtoms = atoms.filter((a) => a.y <= tableTopY + 1 && a.y >= tableBottomY);
  const rows: CurriculumItem[] = [];
  let lastValidAE = '';

  for (const band of bands.sort((a, b) => a.aulaNum - b.aulaNum)) {
    const rowAtoms = tableAtoms.filter((a) => a.y <= band.yTop + 1 && a.y >= band.yBottom - 1);

    const tituloAtoms = rowAtoms.filter((a) => a.x >= cols.aulaMaxX && a.x < cols.conteudoMinX);
    const conteudoAtoms = rowAtoms.filter((a) => a.x >= cols.conteudoMinX && a.x < cols.objetivosMinX);
    const objetivosAtoms = rowAtoms.filter((a) => a.x >= cols.objetivosMinX && a.x < cols.habilidadesMinX);
    const habAtoms = rowAtoms.filter((a) => a.x >= cols.habilidadesMinX && a.x < cols.aeMinX);
    const aeAtoms = rowAtoms.filter((a) => a.x >= cols.aeMinX);

    const titulo = joinWrappedParagraph(groupAtomsIntoLines(tituloAtoms, 4.5), false);
    const conteudo = joinWrappedParagraph(groupAtomsIntoLines(conteudoAtoms, 4.5), true);
    const objetivos = joinWrappedParagraph(groupAtomsIntoLines(objetivosAtoms, 4.5), true);
    const habilidade = cleanTextLine(
      groupAtomsIntoLines(habAtoms, 4.5)
        .join(' ')
        .replace(/\s*,\s*/g, ', ')
        .replace(/([A-Z0-9])\s+(?=(?:EF|EM)\d)/g, '$1, ')
    );
    const aeText = joinWrappedParagraph(groupAtomsIntoLines(aeAtoms, 4.5), false);
    if (aeText) lastValidAE = aeText;

    const anoKey = ano.replace(/\s+/g, '');
    const bimKey = bimestre.replace(/\s+/g, '');

    rows.push({
      id: `${config.idPrefix}-${anoKey}-${bimKey}-${band.aulaNum}`,
      ano,
      bimestre,
      aula: String(band.aulaNum),
      titulo,
      conteudo,
      objetivos,
      habilidade,
      aprendizagem: aeText || lastValidAE,
      disciplina: config.disciplina,
      anoLetivo: '2027',
    });
  }

  return { ano, bimestre, rows };
}

function extractFarolFromPage(
  atoms: TextAtom[],
  pageHeight: number,
  config: PdfTargetConfig
): FarolPaulistaBimester | null {
  const leftAtoms = atoms.filter((a) => a.x < 218);
  const leftText = groupAtomsIntoLines(leftAtoms).join(' ');
  if (!/farol\s+da\s+prova\s+paulista/i.test(leftText)) return null;
  if (!/quest[oõ]es/i.test(leftText) && !/conte[uú]dos\s+avaliados/i.test(groupAtomsIntoLines(atoms).join(' '))) {
    return null;
  }

  const ano = normalizeGradeLabel(leftText);
  const bimestre = normalizeBimesterLabel(leftText);
  if (!ano || !bimestre) return null;

  // Total de questões: number in left panel positioned right above "Questões"
  const questLabel = leftAtoms.find((a) => /^quest[oõ]es?$/i.test(a.str));
  let totalQuestoes = 0;
  if (questLabel) {
    const candidates = leftAtoms
      .filter((a) => /^\d{1,2}$/.test(a.str) && a.y > questLabel.y && a.y < questLabel.y + 60)
      .sort((a, b) => a.y - b.y);
    if (candidates.length > 0) {
      totalQuestoes = parseInt(candidates[0].str, 10);
    }
  }
  if (totalQuestoes === 0) {
    const qMatch = leftText.match(/\b(\d{1,2})\s+quest[oõ]es?\b/i);
    if (qMatch) totalQuestoes = parseInt(qMatch[1], 10);
  }

  // Locate AE headers in middle column (215 <= x < 495)
  const midAtoms = atoms.filter((a) => a.x >= 215 && a.x < 495);
  const midLinesRaw: Array<{ y: number; text: string; atoms: TextAtom[] }> = [];
  for (const a of [...midAtoms].sort((x, y) => y.y - x.y || x.x - y.x)) {
    const existing = midLinesRaw.find((r) => Math.abs(r.y - a.y) <= 5);
    if (existing) existing.atoms.push(a);
    else midLinesRaw.push({ y: a.y, text: '', atoms: [a] });
  }
  for (const r of midLinesRaw) {
    r.text = cleanTextLine(
      r.atoms
        .sort((x, y) => x.x - y.x)
        .map((it) => it.str)
        .join(' ')
    );
  }

  const aeHeaders: Array<{ codigo: string; questoes: number; y: number }> = [];
  for (const line of midLinesRaw) {
    const m = line.text.match(/^(AE\d+)\s*[–—\-]\s*(\d+)\s*quest(?:[aã]o|[oõ]es)/i);
    if (m) {
      aeHeaders.push({
        codigo: m[1].toUpperCase(),
        questoes: parseInt(m[2], 10),
        y: line.y,
      });
    }
  }

  if (aeHeaders.length === 0) return null;
  aeHeaders.sort((a, b) => b.y - a.y);

  // Locate all "Conteúdos Avaliados" header Ys on the right column to separate AE blocks cleanly
  const conteudosHeaderYs = atoms
    .filter((a) => a.x >= 490 && a.x < 680 && /^conte[uú]dos/i.test(a.str))
    .map((a) => a.y)
    .sort((a, b) => b - a);

  const aprendizagens: FarolAprendizagemItem[] = [];

  for (let i = 0; i < aeHeaders.length; i++) {
    const hdr = aeHeaders[i];
    // Right-side section header for this AE is usually aligned near or slightly above hdr.y
    const matchedRightHeaderY =
      conteudosHeaderYs.find((y) => y <= hdr.y + 30 && y >= hdr.y - 25) ??
      conteudosHeaderYs[i] ??
      hdr.y + 18;
    const nextRightHeaderY =
      i < aeHeaders.length - 1
        ? conteudosHeaderYs.find((y) => y <= aeHeaders[i + 1].y + 30 && y >= aeHeaders[i + 1].y - 25) ??
          conteudosHeaderYs[i + 1] ??
          aeHeaders[i + 1].y + 16
        : 8;

    const yBottomMid = i < aeHeaders.length - 1 ? aeHeaders[i + 1].y + 12 : 8;
    const yTopRight = Math.min(pageHeight - 35, matchedRightHeaderY - 4);
    const yBottomRight = i < aeHeaders.length - 1 ? nextRightHeaderY + 4 : 8;

    // Middle column inside band: description + priority ENEM/SAEB badges (H2, H11, D12...)
    const bandMid = midAtoms.filter((a) => a.y < hdr.y - 4 && a.y >= yBottomMid);
    const habBadges: string[] = [];
    const descAtoms: TextAtom[] = [];
    for (const a of bandMid) {
      if (/^(?:H\d{1,2}|D\d{1,3}|EF\d{2}[A-Z]{2}\d{2,3}[A-Z]?|EM13[A-Z]{2,4}\d{2,3}[A-Z]?)$/i.test(a.str)) {
        const up = a.str.toUpperCase();
        if (!habBadges.includes(up)) habBadges.push(up);
      } else if (
        !/^conte[uú]dos?\s+avaliados?$/i.test(a.str) &&
        !/^(?:[1-9]EF|[1-3]EM)\s*[-–—]?$/i.test(a.str.trim()) &&
        !/^(?:[1-9]EF|[1-3]EM)$/i.test(a.str.trim())
      ) {
        descAtoms.push(a);
      }
    }
    const descricao = joinWrappedParagraph(groupAtomsIntoLines(descAtoms), false)
      .replace(/(?:\s+(?:[1-9]EF|[1-3]EM)\s*[-–—]?)+\s*$/gi, '')
      .replace(/[\s\-–—]+$/, '')
      .trim();

    // Right column inside band: Conteúdos Avaliados vs Aulas
    const bandRight = atoms.filter((a) => a.x >= 495 && a.y < yTopRight && a.y >= yBottomRight);
    const isHeaderRowAtom = (a: TextAtom) =>
      /^(?:conte[uú]dos?|avaliados?|aulas?)$/i.test(a.str) && a.y >= yTopRight - 14;

    // Group right-side lesson lists (can start as left as x=780 when listing 5+ lessons like "16, 18, 21, 22 e 24")
    const isAulaToken = (a: TextAtom) =>
      a.x >= 775 && !isHeaderRowAtom(a) && /^[\d,\sae–—\-]+$/i.test(a.str) && a.str.trim().length > 0;

    const candidateAulaAtoms = bandRight.filter((a) => isAulaToken(a));
    const aulaLines: Array<{ y: number; text: string }> = [];
    if (candidateAulaAtoms.length > 0) {
      const sortedAulas = [...candidateAulaAtoms].sort((x, y) => y.y - x.y || x.x - y.x);
      const grouped: Array<{ y: number; atoms: TextAtom[] }> = [];
      for (const a of sortedAulas) {
        const g = grouped.find((r) => Math.abs(r.y - a.y) <= 5.5);
        if (g) g.atoms.push(a);
        else grouped.push({ y: a.y, atoms: [a] });
      }
      for (const g of grouped) {
        const text = cleanTextLine(g.atoms.sort((x, y) => x.x - y.x).map((it) => it.str).join(' '));
        if (/\d/.test(text) && !/[a-df-zçáéíóúâêôãõ]{2,}/i.test(text.replace(/\b(?:e|a)\b/gi, ''))) {
          aulaLines.push({ y: g.y, text });
        }
      }
    }

    const aulaAtomSet = new Set(
      candidateAulaAtoms.filter((a) =>
        aulaLines.some((l) => Math.abs(l.y - a.y) <= 5.5)
      )
    );
    const contentAtoms = bandRight.filter(
      (a) => !aulaAtomSet.has(a) && !isHeaderRowAtom(a) && !/^conte[uú]dos?\s+avaliados?$/i.test(a.str)
    );

    const conteudosAvaliados: FarolConteudoAvaliado[] = [];
    if (aulaLines.length === 0) {
      const desc = joinWrappedParagraph(groupAtomsIntoLines(contentAtoms), false);
      if (desc) {
        conteudosAvaliados.push({ descricao: desc, aulas: '', aulasNumeros: [] });
      }
    } else if (aulaLines.length === 1) {
      const desc = joinWrappedParagraph(groupAtomsIntoLines(contentAtoms), false);
      if (desc) {
        conteudosAvaliados.push({
          descricao: desc,
          aulas: aulaLines[0].text,
          aulasNumeros: parseAulasNumbers(aulaLines[0].text),
        });
      }
    } else {
      const contentLines: Array<{ y: number; text: string }> = [];
      const sortedCont = [...contentAtoms].sort((x, y) => y.y - x.y || x.x - y.x);
      const groupedCont: Array<{ y: number; atoms: TextAtom[] }> = [];
      for (const a of sortedCont) {
        const g = groupedCont.find((r) => Math.abs(r.y - a.y) <= 4.5);
        if (g) g.atoms.push(a);
        else groupedCont.push({ y: a.y, atoms: [a] });
      }
      for (const g of groupedCont) {
        const text = cleanTextLine(g.atoms.sort((x, y) => x.x - y.x).map((it) => it.str).join(' '));
        if (text && !/^conte[uú]dos?\s+avaliados?$/i.test(text)) {
          contentLines.push({ y: g.y, text });
        }
      }

      const buckets = new Map<number, string[]>();
      aulaLines.forEach((_, idx) => buckets.set(idx, []));

      for (const cl of contentLines) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let idx = 0; idx < aulaLines.length; idx++) {
          const dist = Math.abs(cl.y - aulaLines[idx].y);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        }
        buckets.get(bestIdx)!.push(cl.text);
      }

      for (let idx = 0; idx < aulaLines.length; idx++) {
        const linesForAula = buckets.get(idx) || [];
        const desc = joinWrappedParagraph(linesForAula, false);
        if (desc) {
          conteudosAvaliados.push({
            descricao: desc,
            aulas: aulaLines[idx].text,
            aulasNumeros: parseAulasNumbers(aulaLines[idx].text),
          });
        }
      }
    }

    aprendizagens.push({
      codigo: hdr.codigo,
      questoes: hdr.questoes,
      descricao,
      ...(habBadges.length > 0 ? { habilidadesPrioritarias: habBadges } : {}),
      conteudosAvaliados,
    });
  }

  return {
    id: `Farol2027-${slugifyIdPart(config.disciplina)}-${slugifyIdPart(config.segmento === 'ENSINO MÉDIO' ? 'em' : 'ef')}-${slugifyIdPart(ano)}-${slugifyIdPart(bimestre)}`,
    disciplina: config.disciplina,
    segmento: config.segmento,
    ano,
    bimestre,
    anoLetivo: '2027',
    totalQuestoes,
    aprendizagens,
  };
}

function mergeFarolEntries(existing: FarolPaulistaBimester, incoming: FarolPaulistaBimester): FarolPaulistaBimester {
  const totalQuestoes = Math.max(existing.totalQuestoes, incoming.totalQuestoes);
  const byCode = new Map<string, FarolAprendizagemItem>();
  for (const item of [...existing.aprendizagens, ...incoming.aprendizagens]) {
    const prev = byCode.get(item.codigo);
    if (!prev) {
      byCode.set(item.codigo, {
        ...item,
        habilidadesPrioritarias: item.habilidadesPrioritarias ? [...item.habilidadesPrioritarias] : undefined,
        conteudosAvaliados: [...item.conteudosAvaliados],
      });
    } else {
      const seenDesc = new Set(prev.conteudosAvaliados.map((c) => `${c.descricao}|${c.aulas}`));
      for (const c of item.conteudosAvaliados) {
        const key = `${c.descricao}|${c.aulas}`;
        if (!seenDesc.has(key)) {
          prev.conteudosAvaliados.push(c);
          seenDesc.add(key);
        }
      }
      if (item.habilidadesPrioritarias) {
        prev.habilidadesPrioritarias = Array.from(
          new Set([...(prev.habilidadesPrioritarias || []), ...item.habilidadesPrioritarias])
        );
      }
      if (!prev.descricao && item.descricao) prev.descricao = item.descricao;
      prev.questoes = Math.max(prev.questoes, item.questoes);
    }
  }

  const aprendizagens = Array.from(byCode.values()).sort((a, b) => {
    const na = parseInt(a.codigo.replace(/\D/g, ''), 10) || 0;
    const nb = parseInt(b.codigo.replace(/\D/g, ''), 10) || 0;
    return na - nb;
  });

  return {
    ...existing,
    totalQuestoes,
    aprendizagens,
  };
}

async function processPdf(
  pdfPath: string,
  config: PdfTargetConfig
): Promise<{
  lessons: CurriculumItem[];
  farol: FarolPaulistaBimester[];
  pageCount: number;
}> {
  const rawBuf = await fs.readFile(pdfPath);
  const data = new Uint8Array(rawBuf);
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const lessonsMap = new Map<string, CurriculumItem>();
  const farolMap = new Map<string, FarolPaulistaBimester>();

  const needEscopo = Boolean(config.outputFile && config.exportVar);
  let lastValidAEByKey = new Map<string, string>();

  for (let pNum = 1; pNum <= doc.numPages; pNum++) {
    const page = await doc.getPage(pNum);
    const vp = page.getViewport({ scale: 1 });
    const atoms = await getPageAtoms(page);
    if (atoms.length < 5) continue;

    if (needEscopo) {
      const quickTop = atoms
        .filter((a) => a.y > vp.height - 115)
        .map((a) => a.str)
        .join(' ')
        .replace(/\s*-\s*/g, '-');
      if (/escopo[\s-]*sequ[eê]ncia/i.test(quickTop)) {
        const { hYs, vXs } = await getTableBorders(page, vp.width, vp.height);
        const extracted = extractEscopoFromPage(atoms, hYs, vXs, vp.height, config);
        if (extracted) {
          const bimKey = `${extracted.ano}|${extracted.bimestre}`;
          let prevAE = lastValidAEByKey.get(bimKey) || '';
          for (const row of extracted.rows) {
            if (!row.aprendizagem && prevAE) {
              row.aprendizagem = prevAE;
            } else if (row.aprendizagem) {
              prevAE = row.aprendizagem;
            }
            const existing = lessonsMap.get(row.id);
            if (!existing) {
              lessonsMap.set(row.id, row);
            } else {
              // Merge continuation if a lesson spans pages
              if (!existing.titulo && row.titulo) existing.titulo = row.titulo;
              if (!existing.conteudo && row.conteudo) existing.conteudo = row.conteudo;
              if (!existing.objetivos && row.objetivos) existing.objetivos = row.objetivos;
              if (!existing.habilidade && row.habilidade) existing.habilidade = row.habilidade;
              if (!existing.aprendizagem && row.aprendizagem) existing.aprendizagem = row.aprendizagem;
            }
          }
          if (prevAE) lastValidAEByKey.set(bimKey, prevAE);
        }
      }
    }

    const farolEntry = extractFarolFromPage(atoms, vp.height, config);
    if (farolEntry) {
      const existing = farolMap.get(farolEntry.id);
      farolMap.set(
        farolEntry.id,
        existing ? mergeFarolEntries(existing, farolEntry) : farolEntry
      );
    }
  }

  const gradeOrder = (g: string) => {
    const m = g.match(/\d+/);
    return m ? parseInt(m[0], 10) : 99;
  };
  const bimOrder = (b: string) => {
    const m = b.match(/\d+/);
    return m ? parseInt(m[0], 10) : 99;
  };

  const lessons = Array.from(lessonsMap.values()).sort(
    (a, b) =>
      gradeOrder(a.ano) - gradeOrder(b.ano) ||
      bimOrder(a.bimestre) - bimOrder(b.bimestre) ||
      parseInt(a.aula, 10) - parseInt(b.aula, 10)
  );

  const farol = Array.from(farolMap.values()).sort(
    (a, b) =>
      gradeOrder(a.ano) - gradeOrder(b.ano) ||
      bimOrder(a.bimestre) - bimOrder(b.bimestre)
  );

  return { lessons, farol, pageCount: doc.numPages };
}

function summarizeLessons(lessons: CurriculumItem[]): string {
  const byGroup = new Map<string, number[]>();
  for (const l of lessons) {
    const k = `${l.ano} / ${l.bimestre}`;
    const arr = byGroup.get(k) || [];
    arr.push(parseInt(l.aula, 10));
    byGroup.set(k, arr);
  }
  const parts: string[] = [];
  for (const [k, nums] of byGroup.entries()) {
    nums.sort((a, b) => a - b);
    const missing: number[] = [];
    for (let n = 1; n <= nums[nums.length - 1]; n++) {
      if (!nums.includes(n)) missing.push(n);
    }
    parts.push(`${k}: ${nums.length} aulas${missing.length ? ` (faltam: ${missing.join(',')})` : ''}`);
  }
  const emptyFields = lessons.filter(
    (l) => !l.titulo || !l.conteudo || !l.objetivos || !l.habilidade
  ).length;
  return `${parts.join(' | ')} | campos vazios: ${emptyFields}`;
}

async function main() {
  const args = process.argv.slice(2);
  let inputDir = '/tmp/seduc-2027-pdfs';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--input-dir' && args[i + 1]) {
      inputDir = args[i + 1];
      i++;
    }
  }

  const rootDir = path.resolve(process.cwd());
  const allFarol: FarolPaulistaBimester[] = [];

  console.log(`\n=== EXTRAÇÃO POSICIONAL — GUIAS DO CURRÍCULO PRIORIZADO 2027 ===`);
  console.log(`Diretório fonte: ${inputDir}\n`);

  for (const cfg of PDF_TARGETS) {
    const pdfPath = path.join(inputDir, cfg.fileName);
    try {
      await fs.access(pdfPath);
    } catch {
      console.log(`SKIP (não encontrado): ${cfg.fileName}`);
      continue;
    }

    const { lessons, farol, pageCount } = await processPdf(pdfPath, cfg);
    allFarol.push(...farol);

    if (cfg.outputFile && cfg.exportVar) {
      const outPath = path.join(rootDir, cfg.outputFile);
      const fileContent = `import { CurriculumItem } from '../types';\n\n// ${cfg.commentHeader}\nexport const ${cfg.exportVar}: CurriculumItem[] = ${JSON.stringify(lessons, null, 2)};\n`;
      await fs.writeFile(outPath, fileContent, 'utf-8');
      console.log(`✔ ${cfg.fileName} (${pageCount} págs) -> ${cfg.outputFile} [${lessons.length} aulas]`);
      console.log(`  ${summarizeLessons(lessons)}`);
    } else {
      console.log(`✔ ${cfg.fileName} (${pageCount} págs) -> Farol: ${farol.length} bimestres`);
    }
    if (farol.length > 0) {
      const totalAes = farol.reduce((acc, f) => acc + f.aprendizagens.length, 0);
      const totalCont = farol.reduce(
        (acc, f) => acc + f.aprendizagens.reduce((a2, ae) => a2 + ae.conteudosAvaliados.length, 0),
        0
      );
      console.log(`  Farol da Prova Paulista: ${farol.length} entradas, ${totalAes} AEs, ${totalCont} conteúdos avaliados`);
    }
  }

  // Deduplicate and sort Farol entries globally
  const globalFarolMap = new Map<string, FarolPaulistaBimester>();
  for (const f of allFarol) {
    const existing = globalFarolMap.get(f.id);
    globalFarolMap.set(f.id, existing ? mergeFarolEntries(existing, f) : f);
  }
  const finalFarol = Array.from(globalFarolMap.values()).sort(
    (a, b) =>
      a.segmento.localeCompare(b.segmento, 'pt-BR') ||
      a.disciplina.localeCompare(b.disciplina, 'pt-BR') ||
      a.ano.localeCompare(b.ano, 'pt-BR') ||
      a.bimestre.localeCompare(b.bimestre, 'pt-BR')
  );

  const farolOutPath = path.join(rootDir, 'src/data/farolPaulista2027Data.ts');
  const farolContent = `import { FarolPaulistaBimester } from '../types';\n\n// Farol da Prova Paulista — Guias do Currículo Priorizado 2027 (SEDUC-SP)\nexport const FAROL_PAULISTA_2027_DATA: FarolPaulistaBimester[] = ${JSON.stringify(finalFarol, null, 2)};\n`;
  await fs.writeFile(farolOutPath, farolContent, 'utf-8');

  console.log(`\n✔ Farol da Prova Paulista salvo em: src/data/farolPaulista2027Data.ts (${finalFarol.length} bimestres no total)\n`);
}

main().catch((err) => {
  console.error('Erro na extração 2027:', err);
  process.exit(1);
});
