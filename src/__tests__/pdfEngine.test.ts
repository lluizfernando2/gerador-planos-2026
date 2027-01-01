import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  applyEditsToExistingPdf,
  buildPreviewPdfBytesWithFormValues,
  createCustomPdfBlob,
  generateLessonPlanPdfBlob,
  generateStarterPdfTemplate,
  inspectExistingPdf,
  sanitizeForPdfWinAnsi,
  validatePdfFile,
} from '../features/pdf';

describe('Offline PDF Creation and Editing Engine', () => {
  it('validates PDF file extension, size limit, and %PDF magic signature', () => {
    const fakeTxt = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f]).buffer;
    expect(() => validatePdfFile('plano.txt', 5, fakeTxt)).toThrow(/arquivo PDF/i);
    expect(() => validatePdfFile('plano.pdf', 5, fakeTxt)).toThrow(/assinatura PDF/i);

    const validHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]).buffer;
    expect(() => validatePdfFile('grande.pdf', 30 * 1024 * 1024, validHeader)).toThrow(/25 MB/i);
    expect(() => validatePdfFile('ok.pdf', 5, validHeader)).not.toThrow();
  });

  it('sanitizes Portuguese characters safely for WinAnsi while stripping unsupported emojis', () => {
    const out = sanitizeForPdfWinAnsi('Ação pedagógica: 6º Ano — Ciências 🎁');
    expect(out).toContain('Ação pedagógica: 6º Ano - Ciências');
    expect(out).not.toContain('🎁');
  });

  it('generates a multi-week A4 landscape lesson plan PDF embedding the official SEDUC-SP logo', async () => {
    const result = await generateLessonPlanPdfBlob({
      escola: 'E.E. Professora Maria José',
      docente: 'Prof. João Silva',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Língua Portuguesa',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      academicYear: '2027',
      format: 'campinas-leste',
      margins: { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 },
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      semanas: [
        {
          semana: 1,
          periodo: '11/02 a 13/02/2027',
          aulas_escopo: 'Aula 1, Aula 2',
          conteudos: 'Leitura e interpretação de gêneros narrativos com acentuação: á, é, í, ó, ú, ç.',
          ae: 'EF69LP05A - Inferir efeitos de sentido em textos multimodais.',
          acoes_bloom: '<li>Compreender o enredo e os personagens principais.</li>',
          estrategia: 'Material Digital SEDUC-SP e caderno do aluno.',
          avaliacao: 'Participação oral e produção escrita.',
        },
      ],
    });

    expect(result.blob.type).toBe('application/pdf');
    expect(result.fileName).toMatch(/Plano_Ensino_2027_.*\.pdf$/);
    expect(result.pageCount).toBeGreaterThanOrEqual(1);

    const parsed = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(parsed.getPageCount()).toBe(result.pageCount);
  });

  it('creates a custom PDF from scratch with sections and SEDUC logo', async () => {
    const res = await createCustomPdfBlob({
      title: 'Roteiro de Estudos - 1º Bimestre',
      subtitle: 'Secretaria da Educação do Estado de São Paulo',
      schoolName: 'E.E. Modelo Estadual',
      docenteName: 'Profa. Clara Mendes',
      subjectLabel: 'Matemática',
      gradeLabel: '7º Ano',
      bimesterLabel: '1º Bimestre',
      academicYear: '2027',
      orientation: 'portrait',
      fontSize: 13,
      includeLogo: true,
      margins: { top: 2, bottom: 2, left: 2, right: 2 },
      sections: [
        { id: 's1', heading: 'Objetivos', body: 'Desenvolver o raciocínio lógico com frações e porcentagens.' },
        { id: 's2', heading: 'Atividades', body: 'Resolução de problemas em grupo e atividade verificadora.' },
      ],
    });

    expect(res.pageCount).toBe(1);
    expect(res.fileName).toContain('2027.pdf');
    const parsed = await PDFDocument.load(await res.blob.arrayBuffer());
    expect(parsed.getPageCount()).toBe(1);
  });

  it('generates an editable AcroForm PDF starter, previews live fills, adds overlay + blank page, and exports valid PDF', async () => {
    const starterBlob = await generateStarterPdfTemplate('2027');
    const starterBuf = await starterBlob.arrayBuffer();

    const inspected = await inspectExistingPdf(starterBuf, 'Modelo_Plano_2027.pdf');
    expect(inspected.pageCount).toBe(1);
    expect(inspected.formFields.length).toBeGreaterThanOrEqual(8);

    const escolaField = inspected.formFields.find((f) => f.name === 'escola');
    expect(escolaField?.suggestedScalarKey).toBe('escola');

    const previewBytes = await buildPreviewPdfBytesWithFormValues(starterBuf, {
      escola: 'E.E. Exemplo Paulista',
      docente: 'Prof. Carlos Eduardo',
    });
    const previewDoc = await PDFDocument.load(previewBytes);
    expect(previewDoc.getForm().getTextField('escola').getText()).toBe('E.E. Exemplo Paulista');

    const edited = await applyEditsToExistingPdf(starterBuf, 'Modelo_Plano_2027.pdf', {
      formValues: {
        escola: 'E.E. Exemplo Paulista',
        docente: 'Prof. Carlos Eduardo',
        disciplina: 'História',
        serie: '8º Ano',
      },
      textOverlays: [
        {
          id: 'ov-1',
          pageIndex: 0,
          xPct: 0.1,
          yPct: 0.85,
          widthPct: 0.5,
          text: 'Observação inserida pelo docente no editor visual.',
          fontSize: 12,
          bold: true,
          color: 'blue',
          coverBackground: true,
        },
      ],
      logoOverlays: [
        {
          id: 'lg-1',
          pageIndex: 1,
          xPct: 0.06,
          yPct: 0.04,
          widthPct: 0.25,
        },
      ],
      pagePlan: [
        { kind: 'original', sourceIndex: 0 },
        { kind: 'blank', orientation: 'portrait' },
      ],
    });

    expect(edited.pageCount).toBe(2);
    expect(edited.fileName).toBe('Modelo_Plano_2027_editado.pdf');

    const parsedOut = await PDFDocument.load(await edited.blob.arrayBuffer());
    expect(parsedOut.getPageCount()).toBe(2);
  });
});
