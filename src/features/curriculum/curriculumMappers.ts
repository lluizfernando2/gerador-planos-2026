import * as XLSX from 'xlsx';
import { getCurriculumDataByYear, initialCurriculumData } from '../../data/curriculumData';
import { itinerariosEMData } from '../../data/itinerariosEMData';
import { ALL_TECNICO_DATA, mapTecnicoToCurriculum } from '../../data/tecnicoData';
import {
  PROJETO_DE_VIDA_DATA,
  TECNOLOGIA_INOVACAO_DATA,
  ORIENTACAO_ESTUDO_MATEMATICA_DATA,
  ORIENTACAO_ESTUDO_PORTUGUES_DATA,
  EDUCACAO_FINANCEIRA_DATA,
  REDACAO_LEITURA_DATA,
} from '../../data/diversificadaData';
import { AcademicYear, CurriculumItem } from '../../types';

export const MAX_EXCEL_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_EXCEL_SHEETS = 25;
export const MAX_EXCEL_ROWS_PER_SHEET = 5000;

export function mapProyectoVidaToCurriculum(item: any): CurriculumItem {
  if (item.disciplina && item.titulo) {
    return { ...item, raw: item };
  }
  const temaStr = typeof item.tema === 'string' ? item.tema.split('.')[0] : (item.titulo || 'Projeto de Vida');
  return {
    id: item.id || `pv-${item.ano}-${item.bimestre}-${item.aula}`,
    ano: item.ano || '6º Ano',
    bimestre: item.bimestre || '1º Bimestre',
    aula: typeof item.aula === 'string' && item.aula.startsWith('Aula') ? item.aula : `Aula ${item.aula || 1}`,
    titulo: item.titulo || `Tema: ${temaStr}`,
    conteudo:
      item.conteudo ||
      `Dimensão: ${item.dimensao || ''} | Atitude: ${item.atitude || ''} | Prática: ${item.pratica || ''} \n\nContexto: ${item.contexto || ''} \nQuestões: ${item.questoes || ''}`,
    objetivos: item.objetivos || item.compreensao || '',
    habilidade: item.habilidade || '',
    aprendizagem: item.aprendizagem || (item.habilidade ? `${item.habilidade} - ${item.compreensao || ''}` : item.compreensao || ''),
    disciplina: 'Projeto de Vida',
    raw: item,
  };
}

export function mapTecnologiaToCurriculum(item: any): CurriculumItem {
  if (item.disciplina && item.titulo) {
    return { ...item, raw: item };
  }
  const aulaLabel = item.aulaSala
    ? `Aula ${item.aulaSala} (${item.semana || ''})`
    : typeof item.aula === 'string' && item.aula.startsWith('Aula')
    ? item.aula
    : `Aula ${item.aula || 1}`;
  const hab =
    item.habilidade ||
    (item.habComputacaoCodigo && item.habComputacaoCodigo !== 'n/a'
      ? `${item.habComputacaoCodigo}: ${item.habComputacaoTexto || ''}`
      : `${item.habBnccCodigo || ''}: ${item.habBnccTexto || ''}`);
  return {
    id: item.id || `tec-${item.ano}-${item.bimestre}-${item.aula || 1}`,
    ano: item.ano || '6º Ano',
    bimestre: item.bimestre || '1º Bimestre',
    aula: aulaLabel,
    titulo: item.titulo || 'Tecnologia e Inovação',
    conteudo:
      item.conteudo ||
      `Unidade: ${item.unidade || ''} | Formato: ${item.formato || ''} \nConteúdos: ${item.conteudos || ''} \nEntrega: ${item.entrega || ''}`,
    objetivos: item.objetivos || item.objetivo || '',
    habilidade: hab,
    aprendizagem: item.aprendizagem || item.habComputacaoTexto || item.habBnccTexto || '',
    disciplina: 'Tecnologia e Inovação',
    raw: item,
  };
}

export function mapOrientacaoEstudoToCurriculum(item: any): CurriculumItem {
  if (item.disciplina && item.titulo) {
    return { ...item, raw: item };
  }
  const titleGps =
    typeof item.tituloGps === 'string'
      ? item.tituloGps.split('|')[1]?.trim() || item.tituloGps
      : item.titulo || 'Orientação de Estudos';
  const aulaLabel = item.semana
    ? `Aula ${item.aula || 1} (${item.semana})`
    : typeof item.aula === 'string' && item.aula.startsWith('Aula')
    ? item.aula
    : `Aula ${item.aula || 1}`;
  const habCode = item.habilidadeCodigo ? `${item.habilidadeCodigo}: ${item.habilidadeTexto || ''}` : item.habilidade || '';
  return {
    id: item.id || `oe-${item.ano}-${item.bimestre}-${item.aula || 1}`,
    ano: item.ano || '6º Ano',
    bimestre: item.bimestre || '1º Bimestre',
    aula: aulaLabel,
    titulo: titleGps,
    conteudo:
      item.conteudo ||
      `Gênero: ${item.genero || ''} | Eixo: ${item.eixo || ''} \nPráticas Pedagógicas: ${item.praticasPedagogicas || ''} \nPlataforma: ${item.plataforma || ''}`,
    objetivos: item.objetivos || '',
    habilidade: habCode,
    aprendizagem: item.aprendizagem || item.habilidadeTexto || item.praticaLinguagem || '',
    disciplina: item.disciplina || 'Orientação de Estudos - Matemática',
    raw: item,
  };
}

export function mapEducacaoFinanceiraToCurriculum(item: any): CurriculumItem {
  if (item.disciplina && item.titulo) {
    return { ...item, raw: item };
  }
  const habCode = item.habilidadeCodigo ? `${item.habilidadeCodigo}: ${item.habilidadeTexto || ''}` : item.habilidade || '';
  return {
    id: item.id || `ef-${item.ano}-${item.bimestre}-${item.aula || 1}`,
    ano: item.ano || '6º Ano',
    bimestre: item.bimestre || '1º Bimestre',
    aula: typeof item.aula === 'string' && item.aula.startsWith('Aula') ? item.aula : `Aula ${item.aula || 1}`,
    titulo: item.titulo || 'Educação Financeira',
    conteudo:
      item.conteudo ||
      `Unidade Temática: ${item.unidadeTematica || ''} \nObjeto de Conhecimento: ${item.objetoConhecimento || ''} \nConteúdos: ${item.conteudo || ''}`,
    objetivos: item.objetivos || '',
    habilidade: habCode,
    aprendizagem: item.aprendizagem || item.habilidadeTexto || item.objetoConhecimento || '',
    disciplina: 'Educação Financeira',
    raw: item,
  };
}

export function mapRedacaoLeituraToCurriculum(item: any): CurriculumItem {
  if (item.disciplina && item.titulo) {
    return { ...item, raw: item };
  }
  return {
    id: item.id || `rl-${item.ano}-${item.bimestre}-${item.aula || 1}`,
    ano: item.ano || '6º Ano',
    bimestre: item.bimestre || '1º Bimestre',
    aula: typeof item.aula === 'string' && item.aula.startsWith('Aula') ? item.aula : `Aula ${item.aula || 1}`,
    titulo: item.titulo || 'Redação e Leitura',
    conteudo: item.conteudo || `Gênero/Tema: ${item.titulo || ''} \nConteúdos: ${item.conteudo || ''}`,
    objetivos: item.objetivos || '',
    habilidade: item.habilidade || '',
    aprendizagem: item.aprendizagem || '',
    disciplina: 'Redação e leitura',
    raw: item,
  };
}

export const cleanItinerariosEMData = itinerariosEMData.filter(
  (item) =>
    (item.titulo && item.titulo.trim() !== '') ||
    (item.conteudo && item.conteudo.trim() !== '') ||
    (item.objetivos && item.objetivos.trim() !== '')
);

export const allMappedDiversificada: CurriculumItem[] = [
  ...PROJETO_DE_VIDA_DATA.map(mapProyectoVidaToCurriculum),
  ...TECNOLOGIA_INOVACAO_DATA.map(mapTecnologiaToCurriculum),
  ...ORIENTACAO_ESTUDO_MATEMATICA_DATA.map(mapOrientacaoEstudoToCurriculum),
  ...ORIENTACAO_ESTUDO_PORTUGUES_DATA.map(mapOrientacaoEstudoToCurriculum),
  ...EDUCACAO_FINANCEIRA_DATA.map(mapEducacaoFinanceiraToCurriculum),
  ...REDACAO_LEITURA_DATA.map(mapRedacaoLeituraToCurriculum),
];

export const allMappedTecnico: CurriculumItem[] = ALL_TECNICO_DATA.map(mapTecnicoToCurriculum);

function buildCombinedData(baseData: CurriculumItem[]): CurriculumItem[] {
  return [
    ...baseData,
    ...allMappedDiversificada,
    ...cleanItinerariosEMData,
    ...allMappedTecnico,
  ].filter((item: any) => {
    if (!item) return false;
    const t = (item.titulo || item.tema || '').trim();
    const c = (item.conteudo || item.contexto || '').trim();
    const o = (item.objetivos || item.compreensao || '').trim();
    return t !== '' || c !== '' || o !== '';
  });
}

const combinedData2026: CurriculumItem[] = buildCombinedData(getCurriculumDataByYear('2026'));
const combinedData2027: CurriculumItem[] = buildCombinedData(getCurriculumDataByYear('2027'));

export function getCombinedCurriculumDataByYear(year: AcademicYear = '2027'): CurriculumItem[] {
  return year === '2026' ? combinedData2026 : combinedData2027;
}

export const initialCombinedCurriculumData: CurriculumItem[] = buildCombinedData(initialCurriculumData);

export function getOfficialCurriculumData(
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO',
  subjectCategory: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO',
  academicYear: AcademicYear = '2027'
): CurriculumItem[] {
  const baseFgbData = getCurriculumDataByYear(academicYear);

  if (selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS') {
    if (subjectCategory === 'FGB') {
      return baseFgbData.filter((i) => ['6º Ano', '7º Ano', '8º Ano', '9º Ano'].includes(i.ano));
    }
    if (subjectCategory === 'DIVERSIFICADA') {
      return allMappedDiversificada.filter((i) => ['6º Ano', '7º Ano', '8º Ano', '9º Ano'].includes(i.ano));
    }
    return [];
  }

  switch (subjectCategory) {
    case 'FGB':
      return baseFgbData.filter((i) => ['1ª Série', '2ª Série', '3ª Série'].includes(i.ano));
    case 'DIVERSIFICADA':
      return allMappedDiversificada.filter((i) => ['1ª Série', '2ª Série', '3ª Série'].includes(i.ano));
    case 'TECNICO':
      return allMappedTecnico;
    case 'ITINERARIOS':
      return cleanItinerariosEMData;
    default:
      return [];
  }
}

export function getImportedCurriculumData(
  planSubject: string,
  uploadedDb: Record<string, any[][]>
): CurriculumItem[] {
  if (!planSubject || !uploadedDb[planSubject]) return [];
  const sheetData = uploadedDb[planSubject];
  return sheetData.slice(1).map((row, index) => ({
    id: `upload-${planSubject}-${index + 1}`,
    rowIdx: index + 1,
    ano: String(row[0] || '').trim(),
    bimestre: String(row[1] || '').trim(),
    aula: String(row[2] || '').trim(),
    titulo: String(row[3] || '').trim(),
    conteudo: String(row[4] || '').trim(),
    habilidade: String(row[5] || row[4] || '').trim(),
    objetivos: String(row[6] || row[5] || '').trim(),
    disciplina: planSubject,
  }));
}

export function parseExcelCurriculumWorkbook(buffer: ArrayBuffer, fileSize: number): Record<string, any[][]> {
  if (fileSize > MAX_EXCEL_FILE_BYTES) {
    throw new Error('Arquivo Excel excede o limite de 5 MB.');
  }

  const dataArr = new Uint8Array(buffer);
  const workbook = XLSX.read(dataArr, {
    type: 'array',
    sheetRows: MAX_EXCEL_ROWS_PER_SHEET,
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
  });

  if (workbook.SheetNames.length > MAX_EXCEL_SHEETS) {
    throw new Error(`A planilha excede o limite máximo de ${MAX_EXCEL_SHEETS} abas.`);
  }

  const db: Record<string, any[][]> = {};
  workbook.SheetNames.forEach((name) => {
    const safeName = String(name).slice(0, 120);
    const json = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1 }) as any[][];
    db[safeName] = json
      .filter((row) => Array.isArray(row) && row.length > 0)
      .slice(0, MAX_EXCEL_ROWS_PER_SHEET);
  });

  return db;
}
