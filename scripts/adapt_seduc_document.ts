#!/usr/bin/env tsx
/**
 * Script de Extração e Adaptação de Documentos SEDUC-SP ao Escopo-Sequência
 *
 * Extrai informações de qualquer documento da SEDUC-SP (.docx, .pdf, .xlsx, .xls,
 * .csv, .html, .md, .txt, .json) — ou diretamente do catálogo oficial do Escopo-Sequência —
 * e adapta o conteúdo conforme o Escopo-Sequência das disciplinas para:
 *  1. Guia de Aprendizagem (guia-aprendizagem)
 *  2. Plano de Recomposição / Recuperação Contínua (recomposicao)
 *  3. Guia de Aprendizagem específico para o PEI (guia-aprendizagem-pei)
 *  4. Plano de Educação Individualizado / Colaborativo (pei-colaborativo)
 *
 * Uso:
 *   npm run seduc:adapt -- --input ./meu_doc.docx --tipo auto --output ./saida
 *   npm run seduc:adapt -- --disciplina "Matemática" --serie "8º Ano" --bimestre "1º Bimestre" --tipo todos
 *   npm run seduc:adapt -- --listar-disciplinas
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  AdaptationOverrides,
  extractAndAdaptSeducDocuments,
  extractSeducDocumentFromFile,
  listAvailableScopeCatalog,
  matchScopeSequence,
  renderAdaptedDocumentToDocxBuffer,
  renderAdaptedDocumentToHtml,
  renderAdaptedDocumentToMarkdown,
  renderBundleToJson,
  SeducDocumentTypeOption,
  SeducOutputFormat,
} from '../src/features/seduc-adapter';
import { AcademicYear } from '../src/types';

const SUPPORTED_EXTS = new Set([
  '.docx',
  '.pdf',
  '.xlsx',
  '.xls',
  '.csv',
  '.html',
  '.htm',
  '.md',
  '.txt',
  '.json',
]);

interface CliOptions {
  input?: string;
  tipo: SeducDocumentTypeOption;
  output: string;
  formatos: SeducOutputFormat[];
  overrides: AdaptationOverrides;
  listarDisciplinas: boolean;
  somenteExtracao: boolean;
  help: boolean;
}

function printHelp(): void {
  console.log(`
================================================================================
  EXTRATOR E ADAPTADOR DE DOCUMENTOS SEDUC-SP (ESCOPO-SEQUÊNCIA)
================================================================================

Extrai informações de qualquer documento (.docx, .pdf, .xlsx, .csv, .html, .md,
.txt, .json) e adapta o conteúdo ao Escopo-Sequência oficial das disciplinas:

  • guia-aprendizagem      Guia de Aprendizagem (SEDUC-SP)
  • recomposicao           Plano de Recomposição / Recuperação Contínua
  • guia-aprendizagem-pei  Guia de Aprendizagem (Específico para o PEI)
  • pei-colaborativo       Plano de Educação Individualizado / Colaborativo (PAEE)
  • todos                  Gera os 4 documentos simultaneamente
  • auto                   Detecta automaticamente a partir do arquivo de entrada

OPÇÕES:
  -i, --input <arquivo|pasta>   Arquivo ou pasta com documentos SEDUC-SP (opcional)
  -t, --tipo <tipo>             Tipo de documento alvo (padrão: auto)
  -d, --disciplina <nome>       Componente curricular (ex: "Matemática", "História")
  -s, --serie <ano/serie>       Ano/Série (ex: "6º Ano", "9º Ano", "1ª Série")
  -b, --bimestre <periodo>      Bimestre/Semestre (ex: "1º Bimestre", "1º Semestre")
  -a, --ano-letivo <2026|2027>  Ano letivo do Escopo-Sequência (padrão: 2026)
  -e, --escola <nome>           Nome da Unidade Escolar
      --diretoria <nome>        Diretoria de Ensino
      --docente <nome>          Nome do(a) Professor(a) Regente
      --turma <turma>           Turma(s) (ex: "8º A / 8º B")
      --carga-horaria <texto>   Carga horária / total de aulas
      --perfil-estudante <txt>  Perfil funcional/interesses (para PEI Colaborativo)
      --barreiras <txt>         Barreiras identificadas separadas por ";" (PEI Colaborativo)
      --metas <txt>             Foco/metas prioritárias (Recomposição / PEI)
      --paee <nome>             Nome do(a) Professor(a) Especialista PAEE
  -f, --formatos <lista>        Formatos: json,md,html,docx,prompt (padrão: json,md,html,docx)
  -o, --output <diretorio>      Pasta de saída (padrão: ./output/seduc-adaptado)
      --somente-extracao        Apenas extrai dados e gera diagnóstico de alinhamento
      --listar-disciplinas      Lista todas as disciplinas disponíveis no Escopo-Sequência
  -h, --help                    Exibe esta ajuda

EXEMPLOS:
  1) Extrair e adaptar um DOCX/PDF detectando o tipo automaticamente:
     npm run seduc:adapt -- --input ./docs/guia_atual.docx --output ./saida

  2) Adaptar um documento qualquer para TODOS os 4 modelos oficiais SEDUC-SP:
     npm run seduc:adapt -- -i ./docs/plano.pdf -t todos -d "Língua Portuguesa" -s "9º Ano" -b "2º Bimestre"

  3) Gerar diretamente a partir do Escopo-Sequência (sem arquivo de entrada):
     npm run seduc:adapt -- -d "Matemática" -s "1ª Série" -b "1º Bimestre" -a 2027 -t guia-aprendizagem-pei

  4) Gerar Plano de Educação Individualizado / Colaborativo com perfil e barreiras:
     npm run seduc:adapt -- -d "Ciências" -s "7º Ano" -b "1º Bimestre" -t pei-colaborativo \\
       --perfil-estudante "Estudante com interesse visual em mapas e experimentos" \\
       --barreiras "Enunciados longos; vocabulário científico abstrato"

  5) Listar todas as disciplinas, séries e anos letivos no Escopo-Sequência:
     npm run seduc:adapt -- --listar-disciplinas
`);
}

function normalizeTipoOption(raw: string): SeducDocumentTypeOption {
  const norm = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (norm === 'auto') return 'auto';
  if (norm === 'todos' || norm === 'all') return 'todos';
  if (norm === 'guia-aprendizagem' || norm === 'guia' || norm === 'guia-regular') {
    return 'guia-aprendizagem';
  }
  if (
    norm === 'recomposicao' ||
    norm === 'recuperacao' ||
    norm === 'recuperacao-continua' ||
    norm === 'plano-recomposicao'
  ) {
    return 'recomposicao';
  }
  if (
    norm === 'guia-aprendizagem-pei' ||
    norm === 'guia-pei' ||
    norm === 'pei-guia'
  ) {
    return 'guia-aprendizagem-pei';
  }
  if (
    norm === 'pei-colaborativo' ||
    norm === 'colaborativo' ||
    norm === 'individualizado' ||
    norm === 'paee' ||
    norm === 'aee' ||
    norm === 'pei-aee'
  ) {
    return 'pei-colaborativo';
  }

  throw new Error(
    `Tipo de documento inválido: "${raw}". Use: guia-aprendizagem, recomposicao, guia-aprendizagem-pei, pei-colaborativo, todos ou auto.`
  );
}

function parseFormats(raw: string): SeducOutputFormat[] {
  const valid = new Set<SeducOutputFormat>(['json', 'md', 'html', 'docx', 'prompt']);
  const list = raw
    .split(',')
    .map((f) => f.trim().toLowerCase() as SeducOutputFormat)
    .filter(Boolean);

  for (const fmt of list) {
    if (!valid.has(fmt)) {
      throw new Error(`Formato de saída inválido: "${fmt}". Use: json, md, html, docx, prompt.`);
    }
  }
  return list.length > 0 ? Array.from(new Set(list)) : ['json', 'md', 'html', 'docx'];
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    tipo: 'auto',
    output: path.resolve(process.cwd(), 'output', 'seduc-adaptado'),
    formatos: ['json', 'md', 'html', 'docx'],
    overrides: {},
    listarDisciplinas: false,
    somenteExtracao: false,
    help: false,
  };

  const nextVal = (i: number, flag: string): string => {
    const val = argv[i + 1];
    if (!val || val.startsWith('-')) {
      throw new Error(`A opção ${flag} requer um valor.`);
    }
    return val;
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '--listar-disciplinas':
        opts.listarDisciplinas = true;
        break;
      case '--somente-extracao':
        opts.somenteExtracao = true;
        break;
      case '-i':
      case '--input':
        opts.input = nextVal(i, arg);
        i++;
        break;
      case '-t':
      case '--tipo':
        opts.tipo = normalizeTipoOption(nextVal(i, arg));
        i++;
        break;
      case '-d':
      case '--disciplina':
        opts.overrides.disciplina = nextVal(i, arg);
        i++;
        break;
      case '-s':
      case '--serie':
        opts.overrides.serie = nextVal(i, arg);
        i++;
        break;
      case '-b':
      case '--bimestre':
        opts.overrides.bimestre = nextVal(i, arg);
        i++;
        break;
      case '-a':
      case '--ano-letivo': {
        const year = nextVal(i, arg);
        if (year !== '2026' && year !== '2027') {
          throw new Error(`Ano letivo inválido: "${year}". Use 2026 ou 2027.`);
        }
        opts.overrides.anoLetivo = year as AcademicYear;
        i++;
        break;
      }
      case '-e':
      case '--escola':
        opts.overrides.escola = nextVal(i, arg);
        i++;
        break;
      case '--diretoria':
        opts.overrides.diretoriaEnsino = nextVal(i, arg);
        i++;
        break;
      case '--docente':
        opts.overrides.docente = nextVal(i, arg);
        i++;
        break;
      case '--turma':
        opts.overrides.turma = nextVal(i, arg);
        i++;
        break;
      case '--carga-horaria':
        opts.overrides.cargaHoraria = nextVal(i, arg);
        i++;
        break;
      case '--perfil-estudante':
        opts.overrides.perfilEstudante = nextVal(i, arg);
        i++;
        break;
      case '--barreiras':
        opts.overrides.barreiras = nextVal(i, arg);
        i++;
        break;
      case '--metas':
        opts.overrides.metasPrioritarias = nextVal(i, arg);
        i++;
        break;
      case '--paee':
        opts.overrides.professorEspecialista = nextVal(i, arg);
        i++;
        break;
      case '-f':
      case '--formatos':
        opts.formatos = parseFormats(nextVal(i, arg));
        i++;
        break;
      case '-o':
      case '--output':
        opts.output = path.resolve(process.cwd(), nextVal(i, arg));
        i++;
        break;
      default:
        if (arg.startsWith('-')) {
          throw new Error(`Opção desconhecida: ${arg}. Use --help para ver as opções disponíveis.`);
        }
        if (!opts.input) {
          opts.input = arg;
        }
    }
  }

  return opts;
}

function slugify(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'documento';
}

async function resolveInputFiles(inputPath: string): Promise<string[]> {
  const abs = path.resolve(process.cwd(), inputPath);
  const stat = await fs.stat(abs);
  if (stat.isFile()) {
    return [abs];
  }
  if (stat.isDirectory()) {
    const entries = await fs.readdir(abs, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && SUPPORTED_EXTS.has(path.extname(entry.name).toLowerCase()))
      .map((entry) => path.join(abs, entry.name))
      .sort();
  }
  return [];
}

process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EPIPE') {
    process.exit(0);
  }
});

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.help) {
    printHelp();
    return;
  }

  if (opts.listarDisciplinas) {
    const catalog = listAvailableScopeCatalog();
    console.log(`\nCatálogo Oficial de Escopo-Sequência (${catalog.length} entradas):\n`);
    for (const item of catalog) {
      console.log(
        `[${item.categoria.padEnd(13)}] ${item.disciplina} | Anos: ${item.anosLetivos.join('/')} | Séries: ${item.series.join(', ')} | Aulas: ${item.totalAulas}`
      );
    }
    return;
  }

  await fs.mkdir(opts.output, { recursive: true });

  const inputFiles = opts.input ? await resolveInputFiles(opts.input) : [undefined];
  if (opts.input && inputFiles.length === 0) {
    throw new Error(
      `Nenhum arquivo suportado encontrado em "${opts.input}". Extensões aceitas: ${Array.from(SUPPORTED_EXTS).join(', ')}`
    );
  }

  let totalGeneratedFiles = 0;

  for (const filePath of inputFiles) {
    if (opts.somenteExtracao) {
      if (!filePath) {
        throw new Error('O modo --somente-extracao requer --input <arquivo|pasta>.');
      }
      const extraction = await extractSeducDocumentFromFile(filePath);
      const scopeMatch = matchScopeSequence(extraction, opts.overrides);
      const baseSlug = slugify(path.parse(extraction.fileName).name);
      const outPath = path.join(opts.output, `${baseSlug}__extracao-diagnostico.json`);
      await fs.writeFile(
        outPath,
        JSON.stringify({ extraction, scopeMatch: { ...scopeMatch, lessons: undefined, weeks: scopeMatch.weeks.map((w) => ({ ...w, aulas: undefined })) } }, null, 2),
        'utf-8'
      );
      console.log(`✔ Extração salva em: ${outPath}`);
      console.log(
        `  Tipo detectado: ${extraction.metadata.tipoDetectado} (${extraction.metadata.confiancaDeteccao}) | Disciplina: ${scopeMatch.disciplina} | Série: ${scopeMatch.serie} | Bimestre: ${scopeMatch.bimestre} | Cobertura Escopo: ${scopeMatch.alignment.coveragePercent}%`
      );
      totalGeneratedFiles++;
      continue;
    }

    const bundles = await extractAndAdaptSeducDocuments({
      inputFile: filePath,
      tipo: opts.tipo,
      overrides: opts.overrides,
    });

    for (const bundle of bundles) {
      const { extraction, scopeMatch, adaptedDocument } = bundle;
      const baseName = [
        slugify(adaptedDocument.documentType),
        slugify(scopeMatch.disciplina),
        slugify(scopeMatch.serie),
        slugify(scopeMatch.bimestre),
        scopeMatch.anoLetivo,
      ].join('_');

      console.log(`\n▶ ${adaptedDocument.documentLabel}`);
      console.log(
        `  Origem: ${extraction.fileName} | Escopo: ${scopeMatch.disciplina} (${scopeMatch.categoria}) — ${scopeMatch.serie} — ${scopeMatch.bimestre} (${scopeMatch.anoLetivo}) — ${scopeMatch.totalAulas} aula(s)`
      );
      if (scopeMatch.alignment.notes.length > 0) {
        console.log(`  Alinhamento: ${scopeMatch.alignment.notes[0]}`);
      }
      for (const warn of [...extraction.warnings, ...scopeMatch.warnings]) {
        console.log(`  ⚠ ${warn}`);
      }

      if (opts.formatos.includes('json')) {
        const p = path.join(opts.output, `${baseName}.json`);
        await fs.writeFile(p, renderBundleToJson(bundle), 'utf-8');
        console.log(`  ✔ JSON:   ${p}`);
        totalGeneratedFiles++;
      }

      if (opts.formatos.includes('md')) {
        const p = path.join(opts.output, `${baseName}.md`);
        await fs.writeFile(p, renderAdaptedDocumentToMarkdown(adaptedDocument), 'utf-8');
        console.log(`  ✔ MD:     ${p}`);
        totalGeneratedFiles++;
      }

      if (opts.formatos.includes('html')) {
        const p = path.join(opts.output, `${baseName}.html`);
        await fs.writeFile(p, renderAdaptedDocumentToHtml(adaptedDocument), 'utf-8');
        console.log(`  ✔ HTML:   ${p}`);
        totalGeneratedFiles++;
      }

      if (opts.formatos.includes('docx')) {
        const p = path.join(opts.output, `${baseName}.docx`);
        const buffer = await renderAdaptedDocumentToDocxBuffer(adaptedDocument);
        await fs.writeFile(p, buffer);
        console.log(`  ✔ DOCX:   ${p}`);
        totalGeneratedFiles++;
      }

      if (opts.formatos.includes('prompt')) {
        const p = path.join(opts.output, `${baseName}.prompt.txt`);
        await fs.writeFile(p, adaptedDocument.geminiPrompt, 'utf-8');
        console.log(`  ✔ PROMPT: ${p}`);
        totalGeneratedFiles++;
      }
    }
  }

  console.log(`\nConcluído com sucesso! ${totalGeneratedFiles} arquivo(s) gerado(s) em: ${opts.output}\n`);
}

main().catch((err) => {
  console.error(`\n✖ Erro ao executar o adaptador SEDUC-SP: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
