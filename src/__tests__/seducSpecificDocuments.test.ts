import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  ALL_SEDUC_DOCUMENT_TYPES,
  buildStandaloneSeducHtml,
  exportSeducDocumentDocxBuffer,
  extractAndAnalyzeDocument,
  generateSeducDocuments,
  listScopeCatalog,
  resolveSeducTargetMode,
} from '../features/seducDocuments';

function toArrayBuffer(input: Uint8Array | Buffer): ArrayBuffer {
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  return copy.buffer;
}

describe('seducDocuments — Escopo-Sequência, extração e geração', () => {
  it('lista disciplinas, séries e bimestres para 2026 e 2027', () => {
    const all = listScopeCatalog();
    expect(all.length).toBeGreaterThan(20);
    expect(all.some((e) => e.academicYear === '2026')).toBe(true);
    expect(all.some((e) => e.academicYear === '2027')).toBe(true);

    const only2027 = listScopeCatalog('2027');
    expect(only2027.length).toBeGreaterThan(0);
    expect(only2027.every((e) => e.academicYear === '2027')).toBe(true);
    expect(only2027.every((e) => e.grades.length > 0 && e.totalLessons > 0)).toBe(true);
  });

  it('resolve aliases de targetType e rejeita valor inválido', () => {
    expect(resolveSeducTargetMode('auto')).toBe('auto');
    expect(resolveSeducTargetMode('todos')).toBe('todos');
    expect(resolveSeducTargetMode('guia-pei')).toBe('guia-aprendizagem-pei');
    expect(resolveSeducTargetMode('recuperacao')).toBe('recomposicao');
    expect(resolveSeducTargetMode('paee')).toBe('pei-colaborativo');
    expect(resolveSeducTargetMode('plano-ensino')).toBe('plano-ensino-seduc');
    expect(() => resolveSeducTargetMode('modelo-inexistente')).toThrow(/inválido/i);
  });

  it('extrai e detecta automaticamente os 4 tipos em txt, md e html', async () => {
    const cases: Array<{
      fileName: string;
      content: string;
      expectedType: (typeof ALL_SEDUC_DOCUMENT_TYPES)[number];
    }> = [
      {
        fileName: 'guia-lp-9ano.txt',
        content: [
          'Guia de Aprendizagem - Programa Ensino Integral',
          'Disciplina: Língua Portuguesa',
          'Série: 9º Ano',
          'Bimestre: 1º Bimestre',
          'Ano letivo: 2026',
          'Justificativa da unidade e atividades autodidáticas e didático-cooperativas.',
          'Habilidade: EF89LP01, EF09LP04',
        ].join('\n'),
        expectedType: 'guia-aprendizagem-pei',
      },
      {
        fileName: 'recomposicao-mat.md',
        content: [
          '# Plano de Recomposição da Aprendizagem',
          'Resolução SEDUC 42/2024 - Matriz Cognitiva - Grupo 1: Retomada',
          'Disciplina: Matemática | 8º Ano | 1º Bimestre | 2026',
          'Defasagem identificada em EF08MA01 e EF08MA04.',
        ].join('\n'),
        expectedType: 'recomposicao',
      },
      {
        fileName: 'pei-colaborativo-hist.html',
        content: [
          '<html><body><h1>PEI Colaborativo - Educação Especial (AEE)</h1>',
          '<p>Disciplina: História - 1ª Série - 2º Bimestre - 2026</p>',
          '<p>Flexibilização curricular baseada em DUA e tecnologia assistiva.</p>',
          '<p>Barreiras identificadas: Textos extensos; enunciados com múltiplos comandos</p>',
          '<p>Habilidade: EM13CHS101</p></body></html>',
        ].join('\n'),
        expectedType: 'pei-colaborativo',
      },
      {
        fileName: 'plano-ensino-ciencias.txt',
        content: [
          'Plano de Ensino Bimestral - Escopo-Sequência',
          'Disciplina: Ciências - 7º Ano - 1º Bimestre - 2026',
          'Cronograma semanal com Taxonomia de Bloom e Estratégia de verificação.',
          'Habilidade: EF07CI01',
        ].join('\n'),
        expectedType: 'plano-ensino-seduc',
      },
    ];

    for (const tc of cases) {
      const extracted = await extractAndAnalyzeDocument({
        fileName: tc.fileName,
        buffer: toArrayBuffer(Buffer.from(tc.content, 'utf-8')),
      });
      expect(extracted.detectedType).toBe(tc.expectedType);
      expect(extracted.wordCount).toBeGreaterThan(5);
      expect(extracted.detectedSkillCodes.length).toBeGreaterThan(0);
      if (tc.expectedType === 'pei-colaborativo') {
        expect(extracted.detectedBarriers.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('gera todos os 4 modelos com metadados, perfil PEI Colaborativo e destaque prioritário', () => {
    const bundle = generateSeducDocuments({
      targetType: 'todos',
      academicYear: '2026',
      subject: 'Matemática',
      grade: '8º Ano',
      bimester: '1º Bimestre',
      escola: 'Escola Teste',
      docente: 'Docente Teste',
      perfilEstudante: 'Estudante com interesse por mapas visuais',
      barreiras: 'Textos extensos; enunciados com múltiplos comandos',
      paee: 'Profa. Especialista PAEE',
      includeSkillCodes: true,
      highlightPrioritySkills: true,
    });

    expect(bundle.documents).toHaveLength(4);
    expect(bundle.documents.map((d) => d.type)).toEqual([...ALL_SEDUC_DOCUMENT_TYPES]);
    expect(bundle.diagnosis.totalOfficialLessons).toBeGreaterThan(0);
    expect(bundle.diagnosis.priorityExam).toBe('SARESP');

    const peiColab = bundle.documents.find((d) => d.type === 'pei-colaborativo');
    expect(peiColab).toBeDefined();
    expect(peiColab!.markdown).toContain('Estudante com interesse por mapas visuais');
    expect(peiColab!.markdown).toContain('Textos extensos');
    expect(peiColab!.markdown).toContain('Profa. Especialista PAEE');
    expect(peiColab!.html).toContain('SARESP');
    expect(peiColab!.promptText).toContain('DOCUMENTO BASE');
    expect(buildStandaloneSeducHtml(peiColab!)).toContain('<!DOCTYPE html>');
  });

  it('omite códigos BNCC quando includeSkillCodes é false e destaca Provão Paulista no EM', () => {
    const bundle = generateSeducDocuments({
      targetType: 'plano-ensino-seduc',
      academicYear: '2027',
      subject: 'Matemática',
      grade: '1ª Série',
      bimester: '1º Bimestre',
      includeSkillCodes: false,
      highlightPrioritySkills: true,
    });

    const doc = bundle.documents[0];
    expect(bundle.diagnosis.priorityExam).toBe('Provão Paulista');
    expect(doc.metadata.includeSkillCodes).toBe(false);
    expect(doc.markdown).not.toMatch(/EM13MAT\d{3}/);
    expect(doc.markdown).toContain('Provão Paulista');
  });

  it('exporta DOCX válido (assinatura ZIP PK) e re-extrai DOCX e XLSX reais', async () => {
    const bundle = generateSeducDocuments({
      targetType: 'guia-aprendizagem-pei',
      academicYear: '2026',
      subject: 'Língua Portuguesa',
      grade: '9º Ano',
      bimester: '1º Bimestre',
    });

    const docxBuffer = await exportSeducDocumentDocxBuffer(bundle.documents[0]);
    expect(docxBuffer.byteLength).toBeGreaterThan(1000);
    expect(docxBuffer[0]).toBe(0x50); // 'P'
    expect(docxBuffer[1]).toBe(0x4b); // 'K'

    const fromDocx = await extractAndAnalyzeDocument({
      fileName: 'guia-gerado.docx',
      buffer: toArrayBuffer(docxBuffer),
    });
    expect(fromDocx.detectedType).toBe('guia-aprendizagem-pei');
    expect(fromDocx.wordCount).toBeGreaterThan(30);
    expect(fromDocx.detectedSubject).toBe('Língua Portuguesa');

    // Planilha XLSX sintética
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Plano de Recomposição da Aprendizagem', 'Resolução SEDUC 42/2024'],
      ['Disciplina', 'Ciências'],
      ['Série', '7º Ano'],
      ['Bimestre', '1º Bimestre'],
      ['Habilidade', 'EF07CI01 - Matriz Cognitiva - Grupo 1: Retomada'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Recomposicao');
    const xlsxBytes = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const fromXlsx = await extractAndAnalyzeDocument({
      fileName: 'recomposicao.xlsx',
      buffer: toArrayBuffer(xlsxBytes),
    });
    expect(fromXlsx.detectedType).toBe('recomposicao');
    expect(fromXlsx.detectedSubject).toBe('Ciências');
    expect(fromXlsx.detectedSkillCodes).toContain('EF07CI01');
  });
});
