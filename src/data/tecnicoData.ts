import { CurriculumItem } from "../types";
import { ADMIN_INTRO_34_DATA } from "./tecnicoData34";
import { MATEMATICA_APLICADA_DATA } from "./matematicaAplicadaData";
import { MARKETING_ESTRATEGICO_DATA } from "./tecnicoNovasData";
import { GESTAO_FINANCEIRA_DATA } from "./tecnicoGestaoFinanceiraData";
import { GESTAO_OPERACOES_DATA } from "./tecnicoGestaoOperacoesData";
import { INOVACAO_DATA } from "./tecnicoInovacaoData";
import { COMUNICACAO_DATA } from "./tecnicoComunicacaoData";

export interface TecnicoLessonItem {
  id: string;
  ano: string;
  bimestre: string;
  semana?: string;
  disciplina: string;
  codigoComponente?: string;
  chTeoricaPratica?: string;
  aulasSemana?: number;
  unidadeCurricular?: string;
  codigoUnidade?: string;
  temaSemana?: string;
  aulaNumero?: string;
  tituloAula?: string;
  titulo?: string;
  competenciaTecnica?: string;
  competenciaSocioemocional?: string;
  habilidadesTecnicas?: string;
  habilidadesSocioemocionais?: string;
  objetivosAula?: string;
  objetivos?: string;
  objetoConhecimento?: string;
  conteudo?: string;
  habilidade?: string;
  [key: string]: any;
}

export function mapTecnicoToCurriculum(item: any): CurriculumItem {
  return {
    id: item.id || `tec-${Math.random()}`,
    ano: item.ano || "",
    bimestre: item.bimestre || "",
    aula: item.aulaNumero ? String(item.aulaNumero).replace(/Aula\s*/i, '').trim() : String(item.aula || ""),
    titulo: item.tituloAula || item.titulo || "",
    conteudo: item.objetoConhecimento || item.conteudo || "",
    objetivos: item.objetivosAula || item.objetivos || item.competenciaTecnica || "",
    habilidade: item.habilidadesTecnicas || item.habilidade || "",
    disciplina: item.disciplina || "Ensino Técnico",
    raw: item
  };
}

export const ALL_TECNICO_DATA: any[] = [
  ...ADMIN_INTRO_34_DATA,
  ...MATEMATICA_APLICADA_DATA,
  ...MARKETING_ESTRATEGICO_DATA,
  ...GESTAO_FINANCEIRA_DATA,
  ...GESTAO_OPERACOES_DATA,
  ...INOVACAO_DATA,
  ...COMUNICACAO_DATA
];
