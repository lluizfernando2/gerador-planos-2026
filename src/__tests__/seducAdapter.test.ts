import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ALL_SEDUC_DOCUMENT_TYPES,
  detectSeducDocumentType,
  extractAndAdaptSeducDocuments,
  extractSeducDocumentFromFile,
  listAvailableScopeCatalog,
  renderAdaptedDocumentToDocxBuffer,
  renderAdaptedDocumentToHtml,
  renderAdaptedDocumentToMarkdown,
  renderBundleToJson,
} from '../features/seduc-adapter';

async function createTempPdf(filePath: string, textLines: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', async () => {
      try {
        await fs.writeFile(filePath, Buffer.concat(chunks));
        resolve();
      } catch (err) {
        reject(err);
      }
    });
    textLines.forEach((line) => doc.fontSize(11).text(line));
    doc.end();
  });
}

describe('SEDUC-SP Document Extractor & Scope-Sequence Adapter', () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'seduc-adapter-test-'));
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('lists available scope-sequence catalog across FGB, Diversificada, Itinerários and Técnico', () => {
    const catalog = listAvailableScopeCatalog();
    expect(catalog.length).toBeGreaterThan(20);
    const categories = new Set(catalog.map((c) => c.categoria));
    expect(categories.has('FGB')).toBe(true);
    expect(categories.has('DIVERSIFICADA')).toBe(true);
    expect(categories.has('ITINERARIOS')).toBe(true);
    expect(categories.has('TECNICO')).toBe(true);
  });

  it('detects all 4 SEDUC-SP document types accurately from content', () => {
    expect(
      detectSeducDocumentType(
        'GUIA DE APRENDIZAGEM - 1º Bimestre - Justificativa da Unidade - Situações de Aprendizagem - Fontes de Referência',
        'guia_matematica.docx'
      ).tipoDetectado
    ).toBe('guia-aprendizagem');

    expect(
      detectSeducDocumentType(
        'PLANO DE RECOMPOSIÇÃO E RECUPERAÇÃO CONTÍNUA - Resolução SEDUC 42/2024 - Prova Paulista - Reagrupamento Produtivo - Semana de Estudos Intensivos',
        'recomposicao_lp.pdf'
      ).tipoDetectado
    ).toBe('recomposicao');

    expect(
      detectSeducDocumentType(
        'GUIA DE APRENDIZAGEM - PROGRAMA ENSINO INTEGRAL (PEI) - Premissas: Protagonismo Juvenil, Corresponsabilidade - Pedagogia da Presença - Atividades Autodidáticas e Didático-Cooperativas - Tutoria e Clubes Juvenis',
        'guia_pei_ciencias.docx'
      ).tipoDetectado
    ).toBe('guia-aprendizagem-pei');

    expect(
      detectSeducDocumentType(
        'PLANO DE EDUCAÇÃO INDIVIDUALIZADO / COLABORATIVO - PAEE / AEE - Lei 13.146/2015 (LBI) - Desenho Universal para Aprendizagem (DUA) - Tecnologia Assistiva - Barreiras Pedagógicas e Adequação Curricular',
        'pei_colaborativo.docx'
      ).tipoDetectado
    ).toBe('pei-colaborativo');
  });

  it('generates all 4 adapted SEDUC-SP documents directly from official scope-sequence (2026 & 2027)', async () => {
    const bundles = await extractAndAdaptSeducDocuments({
      tipo: 'todos',
      overrides: {
        disciplina: 'Matemática',
        serie: '8º Ano',
        bimestre: '1º Bimestre',
        anoLetivo: '2026',
        escola: 'E.E. Modelo Paulista',
        docente: 'Prof. Carlos Silva',
      },
    });

    expect(bundles).toHaveLength(ALL_SEDUC_DOCUMENT_TYPES.length);

    for (const bundle of bundles) {
      expect(bundle.scopeMatch.disciplina).toBe('Matemática');
      expect(bundle.scopeMatch.serie).toBe('8º Ano');
      expect(bundle.scopeMatch.totalAulas).toBeGreaterThan(0);
      expect(bundle.adaptedDocument.identification['Unidade Escolar']).toBe('E.E. Modelo Paulista');
      expect(bundle.adaptedDocument.sections.length).toBeGreaterThanOrEqual(7);
      expect(bundle.adaptedDocument.geminiPrompt).toContain('Matemática');

      const md = renderAdaptedDocumentToMarkdown(bundle.adaptedDocument);
      expect(md).toContain(bundle.adaptedDocument.documentLabel);

      const html = renderAdaptedDocumentToHtml(bundle.adaptedDocument);
      expect(html).toContain('<colgroup>');
      expect(html).toContain('SECRETARIA DA EDUCAÇÃO DO ESTADO DE SÃO PAULO');

      const jsonStr = renderBundleToJson(bundle);
      const parsedJson = JSON.parse(jsonStr);
      expect(parsedJson.adaptedDocument.documentType).toBe(bundle.adaptedDocument.documentType);
    }

    // Check PEI Guia specifics
    const peiGuia = bundles.find((b) => b.adaptedDocument.documentType === 'guia-aprendizagem-pei')!;
    const peiMd = renderAdaptedDocumentToMarkdown(peiGuia.adaptedDocument);
    expect(peiMd).toContain('Pedagogia da Presença');
    expect(peiMd).toContain('Atividades Autodidáticas');
    expect(peiMd).toContain('Tutoria');

    // Check Recomposição specifics
    const recomposicao = bundles.find((b) => b.adaptedDocument.documentType === 'recomposicao')!;
    const recMd = renderAdaptedDocumentToMarkdown(recomposicao.adaptedDocument);
    expect(recMd).toContain('Resolução SEDUC nº 42/2024');
    expect(recMd).toContain('Matriz de Alinhamento Cognitivo');

    // Check Plano Individualizado / Colaborativo specifics
    const colab = bundles.find((b) => b.adaptedDocument.documentType === 'pei-colaborativo')!;
    const colabMd = renderAdaptedDocumentToMarkdown(colab.adaptedDocument);
    expect(colabMd).toContain('Desenho Universal para a Aprendizagem (DUA)');
    expect(colabMd).toContain('PAEE');
    expect(colabMd).toContain('Lei nº 13.146/2015');
  });

  it('extracts from a generated DOCX file (round-trip) and aligns skills against scope-sequence', async () => {
    const initialBundles = await extractAndAdaptSeducDocuments({
      tipo: 'guia-aprendizagem-pei',
      overrides: {
        disciplina: 'Língua Portuguesa',
        serie: '9º Ano',
        bimestre: '1º Bimestre',
        anoLetivo: '2026',
        escola: 'E.E. PEI Prof. Ana Souza',
        docente: 'Profa. Mariana Oliveira',
      },
    });

    const docxBuffer = await renderAdaptedDocumentToDocxBuffer(initialBundles[0].adaptedDocument);
    // Verify ZIP/DOCX signature PK\x03\x04
    expect(docxBuffer[0]).toBe(0x50);
    expect(docxBuffer[1]).toBe(0x4b);

    const docxPath = path.join(tmpDir, 'guia_pei_lp_9ano.docx');
    await fs.writeFile(docxPath, docxBuffer);

    const extracted = await extractSeducDocumentFromFile(docxPath);
    expect(extracted.fileType).toBe('docx');
    expect(extracted.metadata.tipoDetectado).toBe('guia-aprendizagem-pei');
    expect(extracted.metadata.disciplina).toBe('Língua Portuguesa');
    expect(extracted.metadata.serie).toBe('9º Ano');
    expect(extracted.metadata.bimestre).toBe('1º Bimestre');
    expect(extracted.tables.length).toBeGreaterThanOrEqual(4);
    expect(extracted.pedagogical.habilidades.length).toBeGreaterThan(0);

    // Now adapt that same DOCX into a Plano de Educação Individualizado / Colaborativo!
    const colabBundles = await extractAndAdaptSeducDocuments({
      inputFile: docxPath,
      tipo: 'pei-colaborativo',
      overrides: {
        perfilEstudante: 'Estudante com foco em recursos visuais e histórias em quadrinhos.',
        barreiras: 'Textos extensos sem apoio visual; tempo reduzido em avaliações.',
      },
    });

    expect(colabBundles).toHaveLength(1);
    const colabDoc = colabBundles[0].adaptedDocument;
    expect(colabDoc.identification['Unidade Escolar']).toContain('Ana Souza');
    const colabMd = renderAdaptedDocumentToMarkdown(colabDoc);
    expect(colabMd).toContain('histórias em quadrinhos');
    expect(colabMd).toContain('Textos extensos sem apoio visual');
  });

  it('extracts from a PDF document and adapts it into a Plano de Recomposição', async () => {
    const pdfPath = path.join(tmpDir, 'plano_recomposicao_ciencias.pdf');
    await createTempPdf(pdfPath, [
      'SECRETARIA DA EDUCACAO DO ESTADO DE SAO PAULO - SEDUC-SP',
      'PLANO DE RECOMPOSICAO E RECUPERACAO CONTINUA - 2026',
      'Unidade Escolar: E.E. Parque das Flores',
      'Docente: Prof. Joao Mendes',
      'Componente Curricular: Ciencias',
      'Ano/Serie: 7o Ano',
      'Periodo: 1o Bimestre',
      'Resolucao SEDUC 42/2024 - Prova Paulista e Reagrupamento Produtivo',
      'Habilidades: EF06CI01 - Classificar misturas homogeneas e heterogeneas.',
    ]);

    const bundles = await extractAndAdaptSeducDocuments({
      inputFile: pdfPath,
      tipo: 'auto',
    });

    expect(bundles).toHaveLength(1);
    expect(bundles[0].extraction.fileType).toBe('pdf');
    expect(bundles[0].extraction.metadata.tipoDetectado).toBe('recomposicao');
    expect(bundles[0].scopeMatch.disciplina).toBe('Ciências');
    expect(bundles[0].scopeMatch.serie).toBe('7º Ano');
    expect(bundles[0].scopeMatch.alignment.extraInDocument).toContain('EF06CI01');
  });

  it('extracts from an XLSX spreadsheet and adapts into Guia de Aprendizagem', async () => {
    const xlsxPath = path.join(tmpDir, 'escopo_historia.xlsx');
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['GUIA DE APRENDIZAGEM — SEDUC-SP'],
      ['Componente Curricular:', 'História'],
      ['Ano/Série:', '1ª Série'],
      ['Bimestre:', '2º Bimestre'],
      ['Ano Letivo:', '2026'],
      ['Semana', 'Conteúdo', 'Habilidade'],
      ['Semana 1', 'Formação dos Estados Modernos', 'EM13CHS101 - Analisar e comparar diferentes fontes.'],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet, 'Guia');
    XLSX.writeFile(wb, xlsxPath);

    const bundles = await extractAndAdaptSeducDocuments({
      inputFile: xlsxPath,
      tipo: 'guia-aprendizagem',
    });

    expect(bundles).toHaveLength(1);
    expect(bundles[0].extraction.fileType).toBe('xlsx');
    expect(bundles[0].scopeMatch.disciplina).toBe('História');
    expect(bundles[0].scopeMatch.serie).toBe('1ª Série');
    expect(bundles[0].scopeMatch.bimestre).toBe('2º Bimestre');
    expect(bundles[0].scopeMatch.totalAulas).toBeGreaterThan(0);
  });
});
