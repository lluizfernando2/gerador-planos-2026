import { describe, expect, it } from 'vitest';
import { arteEF2027Data } from '../data/arteEF2027Data';
import { FAROL_PAULISTA_2027_DATA } from '../data/farolPaulista2027Data';
import { geografiaEM2027Data } from '../data/geografiaEM2027Data';
import { historiaEM2027Data } from '../data/historiaEM2027Data';
import { inglesEF2027Data } from '../data/inglesEF2027Data';
import {
  getFarolEvaluatedLessonsMap,
  getFarolPaulistaBimester,
  getFarolPaulistaEntries,
} from '../features/curriculum/farolPaulistaService';
import {
  extractAndAdaptSeducDocuments,
  renderAdaptedDocumentToDocxBuffer,
  renderAdaptedDocumentToHtml,
  renderAdaptedDocumentToMarkdown,
  renderBundleToJson,
} from '../features/seduc-adapter';

describe('2027 Extracted Datasets, Farol da Prova Paulista & Guia Guidelines', () => {
  it('has zero empty core fields and zero duplicate IDs in all 4 newly extracted 2027 datasets', () => {
    const datasets = [
      { name: 'historiaEM2027Data', items: historiaEM2027Data, expectedCount: 138 },
      { name: 'geografiaEM2027Data', items: geografiaEM2027Data, expectedCount: 92 },
      { name: 'arteEF2027Data', items: arteEF2027Data, expectedCount: 138 },
      { name: 'inglesEF2027Data', items: inglesEF2027Data, expectedCount: 184 },
    ];

    for (const ds of datasets) {
      expect(ds.items, ds.name).toHaveLength(ds.expectedCount);
      const ids = new Set<string>();
      for (const item of ds.items) {
        expect(item.anoLetivo, item.id).toBe('2027');
        expect(item.titulo?.trim().length, `${item.id} titulo`).toBeGreaterThan(0);
        expect(item.conteudo?.trim().length, `${item.id} conteudo`).toBeGreaterThan(0);
        expect(item.objetivos?.trim().length, `${item.id} objetivos`).toBeGreaterThan(0);
        expect(item.habilidade?.trim().length, `${item.id} habilidade`).toBeGreaterThan(0);
        expect(ids.has(item.id), `duplicate ${item.id}`).toBe(false);
        ids.add(item.id);
      }
    }
  });

  it('contains valid Farol da Prova Paulista 2027 data across EF and EM subjects', () => {
    expect(FAROL_PAULISTA_2027_DATA.length).toBeGreaterThanOrEqual(120);

    const mat6 = getFarolPaulistaBimester('Matemática', '6º Ano', '1º Bimestre');
    expect(mat6).toBeDefined();
    expect(mat6!.totalQuestoes).toBe(20);
    expect(mat6!.aprendizagens.length).toBe(3);

    const mat6Map = getFarolEvaluatedLessonsMap('Matemática', '6º Ano', '1º Bimestre');
    expect(mat6Map.get(2)?.length).toBeGreaterThan(0);
    expect(mat6Map.get(16)?.length).toBeGreaterThan(0);

    const hist1 = getFarolPaulistaEntries('História', '1ª Série', ['1º Bimestre']);
    expect(hist1).toHaveLength(1);
    expect(hist1[0].totalQuestoes).toBeGreaterThan(0);

    const geo1 = getFarolPaulistaBimester('Geografia', '1ª Série', '1º Bimestre');
    expect(geo1).toBeDefined();
    expect(geo1!.aprendizagens[0].conteudosAvaliados.length).toBeGreaterThan(0);

    const ing1 = getFarolPaulistaBimester('Língua Inglesa', '1ª Série', '1º Bimestre');
    expect(ing1).toBeDefined();
    expect(ing1!.totalQuestoes).toBe(5);
  });

  it('enriches all 4 adapted 2027 documents with Farol da Prova Paulista and official Guia de Aprendizagem guidelines', async () => {
    const bundles = await extractAndAdaptSeducDocuments({
      tipo: 'todos',
      overrides: {
        disciplina: 'História',
        serie: '1ª Série',
        bimestre: '1º Bimestre',
        anoLetivo: '2027',
        escola: 'E.E. Estadual Paulista',
        docente: 'Profa. Helena Martins',
      },
    });

    expect(bundles).toHaveLength(4);
    for (const bundle of bundles) {
      expect(bundle.scopeMatch.farolPaulista).toHaveLength(1);
      const md = renderAdaptedDocumentToMarkdown(bundle.adaptedDocument);
      const html = renderAdaptedDocumentToHtml(bundle.adaptedDocument);
      const json = JSON.parse(renderBundleToJson(bundle));

      expect(md).toContain('Farol da Prova Paulista');
      expect(html).toContain('Farol da Prova Paulista');
      expect(json.scopeSequenceMatch.farolPaulistaCount).toBe(1);
    }

    const guia = bundles.find((b) => b.adaptedDocument.documentType === 'guia-aprendizagem')!;
    const guiaMd = renderAdaptedDocumentToMarkdown(guia.adaptedDocument);
    const guiaHtml = renderAdaptedDocumentToHtml(guia.adaptedDocument);
    expect(guiaMd).toContain('Aproximação com a Realidade do Estudante');
    expect(guiaMd).toContain('Ambientes de Aprendizagem');
    expect(guiaMd).toContain('Resolução SEDUC nº 104/2024');
    expect(guiaMd).toContain('CGPG');
    expect(guiaMd).toContain('Líderes de Turma');
    expect(guiaMd).toContain('https://cmspweb.ip.tv/');
    expect(guiaHtml).toContain('Inserir símbolo');

    const docxBuf = await renderAdaptedDocumentToDocxBuffer(guia.adaptedDocument);
    expect(docxBuf[0]).toBe(0x50);
    expect(docxBuf[1]).toBe(0x4b);
  });

  it('uses engagement rubrics (ET / ES / EP) for Projeto de Vida Guia de Aprendizagem', async () => {
    const bundles = await extractAndAdaptSeducDocuments({
      tipo: 'guia-aprendizagem-pei',
      overrides: {
        disciplina: 'Projeto de Vida',
        serie: '1ª Série',
        bimestre: '1º Bimestre',
        anoLetivo: '2026',
      },
    });
    const md = renderAdaptedDocumentToMarkdown(bundles[0].adaptedDocument);
    expect(md).toContain('ET — Engajamento Total');
    expect(md).toContain('ES — Engajamento Satisfatório');
    expect(md).toContain('EP — Engajamento Parcial');
  });
});
