import { FAROL_PAULISTA_2027_DATA } from '../../data/farolPaulista2027Data';
import { FarolPaulistaBimester } from '../../types';
import { normalizeBimester, normalizeFilter } from './subjectCatalog';

function matchesSubject(a: string, b: string): boolean {
  const na = normalizeFilter(a);
  const nb = normalizeFilter(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if ((na === 'linguainglesa' && nb === 'ingles') || (na === 'ingles' && nb === 'linguainglesa')) {
    return true;
  }
  if ((na === 'linguaportuguesa' && nb === 'portugues') || (na === 'portugues' && nb === 'linguaportuguesa')) {
    return true;
  }
  return false;
}

export function getFarolPaulistaBimester(
  disciplina: string,
  ano: string,
  bimestre: string
): FarolPaulistaBimester | undefined {
  if (!disciplina || !ano || !bimestre) return undefined;
  const targetAno = normalizeFilter(ano);
  const targetBim = normalizeBimester(bimestre);
  return FAROL_PAULISTA_2027_DATA.find(
    (entry) =>
      matchesSubject(entry.disciplina, disciplina) &&
      normalizeFilter(entry.ano) === targetAno &&
      normalizeBimester(entry.bimestre) === targetBim
  );
}

export function getFarolPaulistaEntries(
  disciplina: string,
  ano: string,
  bimesters?: string[]
): FarolPaulistaBimester[] {
  if (!disciplina || !ano) return [];
  const targetAno = normalizeFilter(ano);
  const allowedBims =
    bimesters && bimesters.length > 0 ? new Set(bimesters.map((b) => normalizeBimester(b))) : null;

  return FAROL_PAULISTA_2027_DATA.filter(
    (entry) =>
      matchesSubject(entry.disciplina, disciplina) &&
      normalizeFilter(entry.ano) === targetAno &&
      (!allowedBims || allowedBims.has(normalizeBimester(entry.bimestre)))
  );
}

export function getFarolEvaluatedLessonsMap(
  disciplina: string,
  ano: string,
  bimestre: string
): Map<number, Array<{ aeCodigo: string; descricao: string }>> {
  const map = new Map<number, Array<{ aeCodigo: string; descricao: string }>>();
  const entry = getFarolPaulistaBimester(disciplina, ano, bimestre);
  if (!entry) return map;

  for (const ae of entry.aprendizagens) {
    for (const cont of ae.conteudosAvaliados) {
      for (const aulaNum of cont.aulasNumeros) {
        const list = map.get(aulaNum) || [];
        list.push({ aeCodigo: ae.codigo, descricao: cont.descricao });
        map.set(aulaNum, list);
      }
    }
  }

  return map;
}
