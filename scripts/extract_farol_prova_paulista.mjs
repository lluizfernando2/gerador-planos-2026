import fs from 'node:fs';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();

const SOURCES = [
  {
    file: path.join(ROOT, 'public/assets/aistudio/Matema_tica_-_Anos_Finais_-_2027_4b3d31fb.pdf'),
    pages: [146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157],
    disciplina: 'Matemática',
    segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
    alinhamentoExame: 'SAEB e SARESP',
    expectedTotal: 20,
    expectedMeta: [
      { page: 146, serie: '6º Ano', bimestre: '1º Bimestre' },
      { page: 147, serie: '6º Ano', bimestre: '2º Bimestre' },
      { page: 148, serie: '6º Ano', bimestre: '3º Bimestre' },
      { page: 149, serie: '7º Ano', bimestre: '1º Bimestre' },
      { page: 150, serie: '7º Ano', bimestre: '2º Bimestre' },
      { page: 151, serie: '7º Ano', bimestre: '3º Bimestre' },
      { page: 152, serie: '8º Ano', bimestre: '1º Bimestre' },
      { page: 153, serie: '8º Ano', bimestre: '2º Bimestre' },
      { page: 154, serie: '8º Ano', bimestre: '3º Bimestre' },
      { page: 155, serie: '9º Ano', bimestre: '1º Bimestre' },
      { page: 156, serie: '9º Ano', bimestre: '2º Bimestre' },
      { page: 157, serie: '9º Ano', bimestre: '3º Bimestre' },
    ],
  },
  {
    file: path.join(ROOT, 'public/assets/aistudio/Matema_tica_-_Ensino_M_dio_-_2027_a6596158.pdf'),
    pages: [96, 97, 98, 99, 100, 101],
    disciplina: 'Matemática',
    segmento: 'ENSINO MÉDIO',
    alinhamentoExame: 'ENEM e Provão Paulista',
    expectedTotal: 25,
    expectedMeta: [
      { page: 96, serie: '1ª Série', bimestre: '1º Bimestre' },
      { page: 97, serie: '1ª Série', bimestre: '2º Bimestre' },
      { page: 98, serie: '1ª Série', bimestre: '3º Bimestre' },
      { page: 99, serie: '2ª Série', bimestre: '1º Bimestre' },
      { page: 100, serie: '2ª Série', bimestre: '2º Bimestre' },
      { page: 101, serie: '2ª Série', bimestre: '3º Bimestre' },
    ],
  },
];

function groupByLine(items, tolerance = 2.5) {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > tolerance) return b.y - a.y;
    return a.x - b.x;
  });
  const lines = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - it.y) <= tolerance) {
      last.items.push(it);
      last.y = (last.y * (last.items.length - 1) + it.y) / last.items.length;
    } else {
      lines.push({ y: it.y, items: [it] });
    }
  }
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.text = line.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
    line.minX = line.items[0]?.x ?? 0;
  }
  return lines;
}

function cleanText(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/([a-zà-ÿ])-\s+([a-zà-ÿ])/gi, (match, a, b) => {
      // Keep common hyphenated Portuguese words intact where space was from wrap
      if (['vice', 'pós', 'pré', 'sub', 'auto', 'semi', 'anti', 'multi'].includes(a.toLowerCase())) {
        return `${a}-${b}`;
      }
      return match;
    })
    .replace(/vice-\s+versa/gi, 'vice-versa')
    .replace(/situações-\s+problema/gi, 'situações-problema')
    .replace(/1\s*°/g, '1º')
    .replace(/2\s*°/g, '2º')
    .replace(/3\s*°/g, '3º')
    .replace(/(\d+)\s*º\s+grau/gi, '$1º grau')
    .trim();
}

function parseLessonNums(aulasStr) {
  const nums = [];
  const matches = String(aulasStr || '').match(/\d+/g);
  if (!matches) return nums;
  for (const m of matches) {
    const n = parseInt(m, 10);
    if (Number.isInteger(n) && n > 0 && n !== 999 && !nums.includes(n)) {
      nums.push(n);
    }
  }
  return nums.sort((a, b) => a - b);
}

function extractDescritoresFromLines(lines) {
  const descritores = [];
  const seen = new Set();
  for (const line of lines) {
    // EF pattern: "9EF - D24", "9EF-D24", etc.
    const efMatches = line.text.match(/\dEF\s*-\s*D\d+/gi);
    if (efMatches) {
      for (const m of efMatches) {
        const normalized = m.replace(/\s*-\s*/, ' - ').toUpperCase();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          descritores.push(normalized);
        }
      }
      continue;
    }
    // EM pattern: standalone H1, H15, H20 etc. in lines composed mostly of H-codes
    const tokens = line.text.split(/\s+/).filter(Boolean);
    if (tokens.length > 0 && tokens.every((t) => /^H\d{1,2}$/i.test(t))) {
      for (const t of tokens) {
        const normalized = t.toUpperCase();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          descritores.push(normalized);
        }
      }
    }
  }
  return descritores;
}

function isDescriptorOnlyLine(text) {
  const t = text.trim();
  if (!t) return false;
  const withoutEf = t.replace(/\dEF\s*-\s*D\d+/gi, '').trim();
  if (!withoutEf) return true;
  const tokens = t.split(/\s+/).filter(Boolean);
  if (tokens.length > 0 && tokens.every((tok) => /^H\d{1,2}$/i.test(tok))) return true;
  return false;
}

function isHeaderMarkerLine(text) {
  return /^Conteúdos\s+Avaliados$/i.test(text.trim()) || /^Aulas$/i.test(text.trim());
}

function extractPageBlocks(rawItems) {
  const items = rawItems
    .filter((it) => it.str && it.str.trim())
    .map((it) => ({
      str: it.str,
      x: it.transform[4],
      y: it.transform[5],
      w: it.width || 0,
    }));

  // Partition into columns by X coordinate
  const aeItems = items.filter((it) => it.x >= 220 && it.x < 485);
  const contentItems = items.filter((it) => it.x >= 485 && it.x < 765);
  const aulasItems = items.filter((it) => it.x >= 765);

  const aeLines = groupByLine(aeItems, 2.5);
  const contentLines = groupByLine(contentItems, 2.5);
  const aulasLines = groupByLine(aulasItems, 2.5);

  // Locate each AE header: e.g. "AE1 – 5 questões" or "AE3 – 1 questão"
  const aeHeaders = [];
  for (const line of aeLines) {
    const m = line.text.match(/^(AE\d+)\s*[–—-]\s*(\d+)\s*quest[aãõo]+e?s?$/i);
    if (m) {
      aeHeaders.push({
        aeCode: m[1].toUpperCase(),
        questoes: parseInt(m[2], 10),
        y: line.y,
      });
    }
  }
  aeHeaders.sort((a, b) => b.y - a.y);

  // Locate "Conteúdos Avaliados" header Ys to define clean top boundaries of each block
  const contentHeaderYs = contentLines
    .filter((l) => /^Conteúdos\s+Avaliados$/i.test(l.text))
    .map((l) => l.y)
    .sort((a, b) => b - a);

  const blocks = [];
  for (let i = 0; i < aeHeaders.length; i++) {
    const hdr = aeHeaders[i];
    const nextHdr = aeHeaders[i + 1];

    // Match the closest content header to this AE header (usually within +-15pt)
    const blockHeaderY = contentHeaderYs[i] !== undefined
      ? Math.max(hdr.y, contentHeaderYs[i]) + 10
      : hdr.y + 15;

    const topY = i === 0 ? Infinity : Math.max(blockHeaderY, (contentHeaderYs[i] ?? hdr.y) + 8);
    let bottomY = -Infinity;
    if (nextHdr) {
      const nextContentHdrY = contentHeaderYs[i + 1];
      bottomY = nextContentHdrY !== undefined
        ? Math.max(nextHdr.y, nextContentHdrY) + 6
        : nextHdr.y + 12;
    }

    // Extract AE description + descritores
    const thisAeLines = aeLines.filter((l) => {
      if (l.y >= hdr.y - 2) return false;
      if (nextHdr && l.y <= nextHdr.y + 4) return false;
      if (i + 1 < contentHeaderYs.length && l.y <= contentHeaderYs[i + 1] + 4 && nextHdr && l.y <= nextHdr.y + 15) return false;
      return true;
    });

    // Exclude any next AE header line just in case
    const filteredAeLines = thisAeLines.filter(
      (l) => !/^AE\d+\s*[–—-]\s*\d+\s*quest/i.test(l.text)
    );
    const descritores = extractDescritoresFromLines(filteredAeLines);
    const descLines = filteredAeLines.filter((l) => !isDescriptorOnlyLine(l.text));
    const descricao = cleanText(descLines.map((l) => l.text).join(' '));

    // Extract content rows & aulas rows in this block's Y band
    const blockContentHeaderY = contentHeaderYs[i] ?? (hdr.y + 8);
    const bandTop = i === 0 ? blockContentHeaderY - 1 : Math.min(topY, blockContentHeaderY - 1);
    const bandBottom = bottomY;

    const bandContent = contentLines.filter(
      (l) => l.y < bandTop && l.y > bandBottom && !isHeaderMarkerLine(l.text)
    );
    const rawBandAulas = aulasLines
      .filter((l) => l.y < bandTop && l.y > bandBottom && !isHeaderMarkerLine(l.text))
      .sort((a, b) => b.y - a.y);

    // Join wrapped Aulas lines (e.g. "17, 18, 19, 20," + "21, 22, 23 e 24")
    const aulasSorted = [];
    for (const aLine of rawBandAulas) {
      const prev = aulasSorted[aulasSorted.length - 1];
      if (prev && /[,e]$/i.test(prev.text.trim()) && prev.lastY - aLine.y < 14) {
        prev.text = `${prev.text.trim()} ${aLine.text.trim()}`;
        prev.lastY = aLine.y;
        prev.y = (prev.topY + prev.lastY) / 2;
      } else {
        aulasSorted.push({ text: aLine.text, topY: aLine.y, lastY: aLine.y, y: aLine.y });
      }
    }

    const contentSorted = [...bandContent].sort((a, b) => b.y - a.y);

    const conteudos = [];
    for (let j = 0; j < aulasSorted.length; j++) {
      const aLine = aulasSorted[j];
      const rawAulas = cleanText(aLine.text);
      const lessonNums = parseLessonNums(rawAulas);
      conteudos.push({
        aulasY: aLine.y,
        aulas: rawAulas,
        lessonNums,
        lines: [],
      });
    }

    // Group contentSorted into paragraphs using line gap and sentence-ending period
    const paragraphs = [];
    for (const cLine of contentSorted) {
      const last = paragraphs[paragraphs.length - 1];
      if (last) {
        const gap = last.lastY - cLine.y;
        const lastEndsPeriod = /[.;]$/.test(last.lines[last.lines.length - 1].text.trim());
        // If gap > 13.5 OR previous line ends with a period/semicolon (new content row), start a new paragraph
        if (gap > 13.5 || (lastEndsPeriod && gap > 7)) {
          paragraphs.push({ lines: [cLine], topY: cLine.y, lastY: cLine.y, midY: cLine.y });
        } else {
          last.lines.push(cLine);
          last.lastY = cLine.y;
          last.midY = (last.topY + last.lastY) / 2;
        }
      } else {
        paragraphs.push({ lines: [cLine], topY: cLine.y, lastY: cLine.y, midY: cLine.y });
      }
    }

    let finalConteudos = [];
    if (paragraphs.length === conteudos.length) {
      // Exact 1-to-1 match between visual paragraphs and aulas entries!
      finalConteudos = paragraphs.map((p, idx) => ({
        conteudoAvaliado: cleanText(p.lines.map((l) => l.text).join(' ')),
        aulas: conteudos[idx].aulas,
        lessonNums: conteudos[idx].lessonNums,
      }));
    } else {
      // Fallback: assign each paragraph to the nearest aula row by midY
      for (const p of paragraphs) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let j = 0; j < conteudos.length; j++) {
          const d = Math.abs(conteudos[j].aulasY - p.midY);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = j;
          }
        }
        if (conteudos[bestIdx]) {
          conteudos[bestIdx].lines.push(...p.lines);
        }
      }
      finalConteudos = conteudos
        .map((c) => ({
          conteudoAvaliado: cleanText(c.lines.map((l) => l.text).join(' ')),
          aulas: c.aulas,
          lessonNums: c.lessonNums,
        }))
        .filter((c) => c.conteudoAvaliado.length > 0);

      // Debug notice if fallback was triggered
      console.warn(
        `[fallback] ${hdr.aeCode}: paragraphs=${paragraphs.length}, aulas=${conteudos.length}`
      );
      if (paragraphs.length !== conteudos.length) {
        console.warn('  paragraphs:', paragraphs.map((p) => `[y=${Math.round(p.topY)}..${Math.round(p.lastY)}] ${p.lines.map(l => l.text).join(' ').slice(0, 60)}`));
        console.warn('  aulas:', conteudos.map((c) => `[y=${Math.round(c.aulasY)}] ${c.aulas}`));
      }
    }

    blocks.push({
      aeCode: hdr.aeCode,
      questoes: hdr.questoes,
      descricao,
      descritores,
      conteudos: finalConteudos,
    });
  }

  return blocks;
}

async function main() {
  const results = [];

  for (const src of SOURCES) {
    if (!fs.existsSync(src.file)) {
      throw new Error(`Missing source PDF: ${src.file}`);
    }
    const data = new Uint8Array(fs.readFileSync(src.file));
    const doc = await pdfjs.getDocument({ data }).promise;

    for (const meta of src.expectedMeta) {
      const page = await doc.getPage(meta.page);
      const tc = await page.getTextContent();
      const blocks = extractPageBlocks(tc.items);

      const entry = {
        disciplina: src.disciplina,
        segmento: src.segmento,
        serie: meta.serie,
        bimestre: meta.bimestre,
        totalQuestoes: src.expectedTotal,
        alinhamentoExame: src.alinhamentoExame,
        blocos: blocks,
      };
      results.push(entry);
    }
  }

  // Strict validations
  const errors = [];
  if (results.length !== 18) {
    errors.push(`Expected 18 records, got ${results.length}`);
  }

  for (const rec of results) {
    const label = `${rec.disciplina} ${rec.serie} ${rec.bimestre}`;
    const sum = rec.blocos.reduce((s, b) => s + b.questoes, 0);
    if (sum !== rec.totalQuestoes) {
      errors.push(`${label}: sum of questoes = ${sum}, expected ${rec.totalQuestoes}`);
    }
    if (rec.blocos.length === 0) {
      errors.push(`${label}: no AE blocks extracted`);
    }
    for (const b of rec.blocos) {
      if (!/^AE\d+$/.test(b.aeCode)) {
        errors.push(`${label}: invalid aeCode "${b.aeCode}"`);
      }
      if (!b.descricao || b.descricao.length <= 10) {
        errors.push(`${label} ${b.aeCode}: description too short "${b.descricao}"`);
      }
      if (!b.conteudos || b.conteudos.length < 1) {
        errors.push(`${label} ${b.aeCode}: no conteudos extracted`);
      }
      for (const c of b.conteudos) {
        if (!c.conteudoAvaliado || c.conteudoAvaliado.length <= 5) {
          errors.push(`${label} ${b.aeCode}: conteudoAvaliado too short "${c.conteudoAvaliado}"`);
        }
        if (!c.aulas || !c.lessonNums || c.lessonNums.length < 1) {
          errors.push(`${label} ${b.aeCode}: invalid aulas "${c.aulas}" for "${c.conteudoAvaliado}"`);
        }
        for (const n of c.lessonNums) {
          if (!Number.isInteger(n) || n <= 0) {
            errors.push(`${label} ${b.aeCode}: invalid lessonNum ${n}`);
          }
        }
      }
    }
  }

  const outPath = path.join(ROOT, 'src/data/provaPaulistaFarolData.ts');
  const fileContent = `// Dados oficiais extraídos diretamente dos Guias do Currículo Priorizado 2027 (SEDUC-SP)
// Fontes:
// - Matema_tica_-_Anos_Finais_-_2027_4b3d31fb.pdf (páginas 146–157)
// - Matema_tica_-_Ensino_M_dio_-_2027_a6596158.pdf (páginas 96–101)
// Gerado por scripts/extract_farol_prova_paulista.mjs

export interface FarolContentRow {
  conteudoAvaliado: string;
  aulas: string;
  lessonNums: number[];
}

export interface FarolAeBlock {
  aeCode: string;
  questoes: number;
  descricao: string;
  descritores: string[];
  conteudos: FarolContentRow[];
}

export interface ProvaPaulistaFarol {
  disciplina: string;
  segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  serie: string;
  bimestre: string;
  totalQuestoes: number;
  alinhamentoExame: string;
  blocos: FarolAeBlock[];
}

export const PROVA_PAULISTA_FAROL_DATA: ProvaPaulistaFarol[] = ${JSON.stringify(results, null, 2)};
`;

  fs.writeFileSync(outPath, fileContent, 'utf8');

  if (errors.length > 0) {
    console.error('VALIDATION FAILED:');
    for (const e of errors) console.error('  -', e);
    process.exit(1);
  }

  console.log(`SUCCESS: Extracted and validated ${results.length} Prova Paulista Faróis -> ${outPath}`);
  for (const rec of results) {
    const sum = rec.blocos.reduce((s, b) => s + b.questoes, 0);
    const totalRows = rec.blocos.reduce((s, b) => s + b.conteudos.length, 0);
    console.log(`  - ${rec.serie} · ${rec.bimestre}: ${rec.blocos.length} AEs, ${sum} questões, ${totalRows} conteúdos`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
