import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_SEDUC_EXPORT_FORMATS,
  buildAlignmentDiagnosis,
  buildStandaloneSeducHtml,
  exportSeducDocumentDocxBuffer,
  extractAndAnalyzeDocument,
  ExtractedSourceDocument,
  generateSeducDocuments,
  inferSegmentFromGrade,
  listScopeCatalog,
  resolveSeducTargetMode,
  SeducExportFormat,
  SUPPORTED_SEDUC_EXTENSIONS,
} from '../src/features/seducDocuments';
import type { AcademicYear } from '../src/types';

interface CliArgs {
  help: boolean;
  listarDisciplinas: boolean;
  somenteExtracao: boolean;
  semCodigos: boolean;
  input?: string;
  output: string;
  tipo?: string;
  disciplina?: string;
  serie?: string;
  bimestre?: string;
  ano?: AcademicYear;
  escola?: string;
  docente?: string;
  perfilEstudante?: string;
  barreiras?: string;
  paee?: string;
  formatos: SeducExportFormat[];
}

function printHelp(): void {
  console.log(`
Adaptador de Documentos Específicos SEDUC-SP (100% offline)

Uso:
  npm run seduc:adapt -- [opções]

Opções principais:
  --listar-disciplinas            Lista disciplinas, séries, bimestres e aulas do Escopo-Sequência
  -i, --input <arquivo|pasta>     Arquivo (.docx, .pdf, .xlsx, .html, .md, .txt) ou pasta inteira
  -o, --output <pasta>            Pasta de saída (padrão: ./saida-seduc)
  -t, --tipo <modo>               auto | todos | guia-aprendizagem-pei | recomposicao | pei-colaborativo | plano-ensino-seduc
  -d, --disciplina <nome>         Componente curricular (ex.: "Matemática")
  -s, --serie <ano/série>         Ano/Série (ex.: "8º Ano", "1ª Série")
  -b, --bimestre <bim>            Bimestre (ex.: "1º Bimestre")
  -a, --ano <2026|2027>           Ano letivo de referência (padrão: 2027)
  --escola <nome>                 Nome da unidade escolar
  --docente <nome>                Nome do(a) docente regente
  --perfil-estudante <texto>      Perfil e interesses do estudante (PEI Colaborativo)
  --barreiras <lista>             Barreiras separadas por ";" (PEI Colaborativo)
  --paee <nome>                   Professor(a) Especialista PAEE (PEI Colaborativo)
  --formatos <lista>              json,md,html,docx,prompt (padrão: json,md,html,docx)
  --somente-extracao              Gera apenas JSON com extração e diagnóstico de alinhamento
  --sem-codigos                   Oculta códigos BNCC/Currículo Paulista na saída
  -h, --help                      Exibe esta ajuda

Exemplos:
  npm run seduc:adapt -- --listar-disciplinas
  npm run seduc:adapt -- -i ./plano.pdf -t todos -d "Matemática" -s "8º Ano" -b "1º Bimestre" -a 2026 -o ./saida
  npm run seduc:adapt -- -d "Língua Portuguesa" -s "9º Ano" -b "1º Bimestre" -t guia-aprendizagem-pei
  npm run seduc:adapt -- -d "Ciências" -s "7º Ano" -b "1º Bimestre" -t recomposicao
  npm run seduc:adapt -- -d "História" -s "1ª Série" -b "2º Bimestre" -t pei-colaborativo --perfil-estudante "Interesse por mapas" --barreiras "Textos extensos; múltiplos comandos" --paee "Profa. Especialista PAEE" --formatos json,md,html,docx,prompt
  npm run seduc:adapt -- -i ./documento.pdf --somente-extracao -o ./saida
`);
}

function parseFormats(raw?: string): SeducExportFormat[] {
  if (!raw) return ['json', 'md', 'html', 'docx'];
  const requested = raw
    .split(',')
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);
  const valid: SeducExportFormat[] = [];
  for (const item of requested) {
    if ((ALL_SEDUC_EXPORT_FORMATS as readonly string[]).includes(item)) {
      const fmt = item as SeducExportFormat;
      if (!valid.includes(fmt)) valid.push(fmt);
    } else {
      throw new Error(
        `Formato inválido: "${item}". Use: ${ALL_SEDUC_EXPORT_FORMATS.join(', ')}.`
      );
    }
  }
  return valid.length > 0 ? valid : ['json', 'md', 'html', 'docx'];
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    help: false,
    listarDisciplinas: false,
    somenteExtracao: false,
    semCodigos: false,
    output: './saida-seduc',
    formatos: ['json', 'md', 'html', 'docx'],
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`A opção "${token}" precisa de um valor.`);
      }
      return argv[++i];
    };

    switch (token) {
      case '-h':
      case '--help':
        args.help = true;
        break;
      case '--listar-disciplinas':
        args.listarDisciplinas = true;
        break;
      case '--somente-extracao':
        args.somenteExtracao = true;
        break;
      case '--sem-codigos':
        args.semCodigos = true;
        break;
      case '-i':
      case '--input':
        args.input = next();
        break;
      case '-o':
      case '--output':
        args.output = next();
        break;
      case '-t':
      case '--tipo':
        args.tipo = next();
        break;
      case '-d':
      case '--disciplina':
        args.disciplina = next();
        break;
      case '-s':
      case '--serie':
        args.serie = next();
        break;
      case '-b':
      case '--bimestre':
        args.bimestre = next();
        break;
      case '-a':
      case '--ano': {
        const yr = next().trim();
        if (yr !== '2026' && yr !== '2027') {
          throw new Error(`Ano letivo inválido: "${yr}". Use 2026 ou 2027.`);
        }
        args.ano = yr;
        break;
      }
      case '--escola':
        args.escola = next();
        break;
      case '--docente':
        args.docente = next();
        break;
      case '--perfil-estudante':
        args.perfilEstudante = next();
        break;
      case '--barreiras':
        args.barreiras = next();
        break;
      case '--paee':
        args.paee = next();
        break;
      case '--formatos':
        args.formatos = parseFormats(next());
        break;
      default:
        throw new Error(`Opção desconhecida: "${token}". Use --help para ver as opções.`);
    }
  }

  return args;
}

function slugFileName(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'documento'
  );
}

function collectInputFiles(inputPath: string): string[] {
  const resolved = path.resolve(inputPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Caminho de entrada não encontrado: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (stat.isFile()) {
    return [resolved];
  }
  if (stat.isDirectory()) {
    const entries = fs.readdirSync(resolved);
    const files = entries
      .map((name) => path.join(resolved, name))
      .filter((full) => {
        if (!fs.statSync(full).isFile()) return false;
        const ext = path.extname(full).toLowerCase();
        return SUPPORTED_SEDUC_EXTENSIONS.includes(ext);
      })
      .sort();
    if (files.length === 0) {
      throw new Error(
        `Nenhum arquivo suportado (${SUPPORTED_SEDUC_EXTENSIONS.join(', ')}) encontrado em: ${resolved}`
      );
    }
    return files;
  }
  throw new Error(`Caminho inválido: ${resolved}`);
}

async function loadPdfJsIfNeeded(files: string[]): Promise<any | undefined> {
  const hasPdf = files.some((f) => path.extname(f).toLowerCase() === '.pdf');
  if (!hasPdf) return undefined;
  return await import('pdfjs-dist/legacy/build/pdf.mjs');
}

function runListCatalog(yearFilter?: AcademicYear): void {
  const catalog = listScopeCatalog(yearFilter);
  const byYear = new Map<AcademicYear, typeof catalog>();
  for (const entry of catalog) {
    const arr = byYear.get(entry.academicYear) || [];
    arr.push(entry);
    byYear.set(entry.academicYear, arr);
  }

  console.log('\n=== Catálogo Oficial Escopo-Sequência SEDUC-SP ===');
  for (const [year, entries] of byYear.entries()) {
    console.log(`\nAno Letivo ${year} (${entries.length} componentes):`);
    for (const entry of entries) {
      const segLabel = entry.segment === 'ENSINO MÉDIO' ? 'EM' : 'EF';
      console.log(
        `  [${segLabel} · ${entry.category}] ${entry.subject.padEnd(36)} | Séries: ${entry.grades.join(', ')} | Aulas: ${entry.totalLessons}`
      );
    }
  }
  console.log('');
}

async function writeBundleOutputs(
  outDir: string,
  basePrefix: string,
  args: CliArgs,
  extracted: ExtractedSourceDocument | null
): Promise<void> {
  fs.mkdirSync(outDir, { recursive: true });

  const resolvedYear: AcademicYear =
    args.ano || extracted?.detectedYear || '2027';
  const resolvedSubject =
    args.disciplina || extracted?.detectedSubject || 'Matemática';
  const resolvedGrade =
    args.serie || extracted?.detectedGrade || '6º Ano';
  const resolvedBimester =
    args.bimestre || extracted?.detectedBimester || '1º Bimestre';
  const resolvedSegment = inferSegmentFromGrade(resolvedGrade);

  if (args.somenteExtracao) {
    const { diagnosis } = buildAlignmentDiagnosis(extracted, {
      academicYear: resolvedYear,
      segment: resolvedSegment,
      subject: resolvedSubject,
      grade: resolvedGrade,
      bimester: resolvedBimester,
    });
    const outPath = path.join(outDir, `diagnostico-${basePrefix}.json`);
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          extracao: extracted
            ? {
                fileName: extracted.fileName,
                extension: extracted.extension,
                wordCount: extracted.wordCount,
                detectedType: extracted.detectedType,
                detectedTypeConfidence: extracted.detectedTypeConfidence,
                detectedSubject: extracted.detectedSubject,
                detectedGrade: extracted.detectedGrade,
                detectedBimester: extracted.detectedBimester,
                detectedYear: extracted.detectedYear,
                detectedSchool: extracted.detectedSchool,
                detectedTeacher: extracted.detectedTeacher,
                detectedSkillCodes: extracted.detectedSkillCodes,
                detectedPriorityCodes: extracted.detectedPriorityCodes,
                detectedBarriers: extracted.detectedBarriers,
                paragraphsCount: extracted.paragraphs.length,
                tablesCount: extracted.tables.length,
              }
            : null,
          diagnostico: diagnosis,
        },
        null,
        2
      ),
      'utf8'
    );
    console.log(
      `✓ Diagnóstico salvo em: ${outPath} (Alinhamento: ${diagnosis.alignmentScore}%, Aulas oficiais: ${diagnosis.totalOfficialLessons}, Prioridades ${diagnosis.priorityExam}: ${diagnosis.coveredPriorityCodes.length}/${diagnosis.officialPriorityCodes.length})`
    );
    return;
  }

  const targetMode = resolveSeducTargetMode(
    args.tipo || (extracted ? 'auto' : 'plano-ensino-seduc')
  );

  const bundle = generateSeducDocuments({
    targetType: targetMode,
    academicYear: resolvedYear,
    segment: resolvedSegment,
    subject: resolvedSubject,
    grade: resolvedGrade,
    bimester: resolvedBimester,
    escola: args.escola,
    docente: args.docente,
    perfilEstudante: args.perfilEstudante,
    barreiras: args.barreiras,
    paee: args.paee,
    includeSkillCodes: !args.semCodigos,
    highlightPrioritySkills: true,
    extractedSource: extracted,
  });

  console.log(
    `\n→ Gerando ${bundle.documents.length} documento(s) para ${bundle.diagnosis.subject} · ${bundle.diagnosis.grade} · ${bundle.diagnosis.bimester} (${bundle.diagnosis.resolvedAcademicYear}) | Alinhamento: ${bundle.diagnosis.alignmentScore}%`
  );

  for (const doc of bundle.documents) {
    const stemPrefix = extracted
      ? basePrefix
      : slugFileName(
          `${bundle.diagnosis.subject}-${bundle.diagnosis.grade}-${bundle.diagnosis.bimester}-${bundle.diagnosis.resolvedAcademicYear}`
        );
    const stem = `${stemPrefix}-${doc.slug}`;
    const written: string[] = [];

    if (args.formatos.includes('json')) {
      const f = path.join(outDir, `${stem}.json`);
      fs.writeFileSync(f, JSON.stringify(doc.jsonData, null, 2), 'utf8');
      written.push('json');
    }
    if (args.formatos.includes('md')) {
      const f = path.join(outDir, `${stem}.md`);
      fs.writeFileSync(f, doc.markdown, 'utf8');
      written.push('md');
    }
    if (args.formatos.includes('html')) {
      const f = path.join(outDir, `${stem}.html`);
      fs.writeFileSync(f, buildStandaloneSeducHtml(doc), 'utf8');
      written.push('html');
    }
    if (args.formatos.includes('docx')) {
      const f = path.join(outDir, `${stem}.docx`);
      const buf = await exportSeducDocumentDocxBuffer(doc);
      fs.writeFileSync(f, buf);
      written.push('docx');
    }
    if (args.formatos.includes('prompt')) {
      const f = path.join(outDir, `${stem}.prompt.txt`);
      fs.writeFileSync(f, doc.promptText, 'utf8');
      written.push('prompt');
    }

    console.log(`  ✓ ${doc.title}: ${written.join(', ')} -> ${path.join(outDir, stem)}.*`);
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  if (args.listarDisciplinas) {
    runListCatalog(args.ano);
    return;
  }

  const outDir = path.resolve(args.output);

  if (args.input) {
    const files = collectInputFiles(args.input);
    const pdfJsModule = await loadPdfJsIfNeeded(files);
    for (const filePath of files) {
      const rawBuf = fs.readFileSync(filePath);
      const arrayBuf = rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength);
      const fileName = path.basename(filePath);
      const extracted = await extractAndAnalyzeDocument({
        fileName,
        buffer: arrayBuf,
        pdfJsModule,
      });
      console.log(
        `\nArquivo lido: ${fileName} (${extracted.wordCount} palavras | tipo detectado: ${extracted.detectedType} [${extracted.detectedTypeConfidence}])`
      );
      const prefix = slugFileName(path.basename(fileName, path.extname(fileName)));
      await writeBundleOutputs(outDir, prefix, args, extracted);
    }
    return;
  }

  const prefix = slugFileName(
    `${args.disciplina || 'matematica'}-${args.serie || '6ano'}-${args.bimestre || '1bim'}-${args.ano || '2027'}`
  );
  await writeBundleOutputs(outDir, prefix, args, null);
}

main().catch((err) => {
  console.error(`\n[seduc:adapt] Erro: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
