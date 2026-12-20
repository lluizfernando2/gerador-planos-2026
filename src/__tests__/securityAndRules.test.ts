import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { buildDocumentHTML } from '../lib/documentGenerator';
import { buildAvaEfapeDocumentHTML } from '../data/subjectMappings';
import { buildRecoveryPlanHTML, PRESET_RECOVERY_TEMPLATES } from '../data/recoveryTemplates';
import { sanitizePreviewHtml } from '../lib/sanitizePreviewHtml';
import { sanitizeHtmlForExport } from '../features/documents/exportService';
import { documentEngine } from '../features/documents/documentEngine';
import { PlanningToDocumentAdapter } from '../features/documents/adapter/PlanningToDocumentAdapter';
import { generateBimesterPlan } from '../features/planning/planGenerator';
import { MAX_EXCEL_FILE_BYTES, parseExcelCurriculumWorkbook } from '../features/curriculum/curriculumMappers';
import { initialCurriculumData } from '../data/curriculumData';

describe('Security, XSS, Export Units, Plan Generator & Firestore Rules Verification', () => {
  const xssPayload = '<img src=x onerror="alert(1)"><script>window.__xss=true</script>';

  it('escapes HTML and strips XSS payloads in document generators and sanitizers', () => {
    const docHtml = buildDocumentHTML(
      xssPayload,
      xssPayload,
      'Ensino Fundamental',
      xssPayload,
      '6º Ano',
      '4º Bimestre',
      [],
      xssPayload,
      xssPayload
    );
    expect(docHtml).not.toContain('<script>');
    expect(docHtml).not.toContain('<img src=x');
    expect(docHtml.toLowerCase()).toContain('&lt;script&gt;');
    expect(docHtml.toLowerCase()).toContain('&lt;img src=x');

    const efapeHtml = buildAvaEfapeDocumentHTML(
      xssPayload,
      xssPayload,
      'Ensino Fundamental',
      xssPayload,
      '6º Ano',
      '4º Bimestre',
      [],
      [
        {
          semana: 1,
          periodo: '12/10 a 16/10/2026',
          aulas_escopo: '1, 2',
          ae: 'AE teste',
          acoes_bloom: 'Analisar',
          conteudos: 'Conteúdo teste',
          estrategia: 'C- Estudo dirigido;',
          avaliacao: 'Formativa',
        },
      ],
      xssPayload,
      xssPayload
    );
    expect(efapeHtml).not.toContain('<script>');
    expect(efapeHtml).not.toContain('<img src=x');
    expect(efapeHtml.toLowerCase()).toContain('&lt;script&gt;');

    const recHtml = buildRecoveryPlanHTML(
      xssPayload,
      xssPayload,
      Object.values(PRESET_RECOVERY_TEMPLATES)[0],
      {
        componente: xssPayload,
        ano: '9º Ano',
        bimestre: '1º Bimestre',
        aprendizagemEssencial: xssPayload,
        descritores: xssPayload,
        aulas: 4,
      }
    );
    expect(recHtml).not.toContain('<script>');
    expect(recHtml).not.toContain('<img src=x');
    expect(recHtml.toLowerCase()).toContain('&lt;script&gt;');

    const sanitizedPreview = sanitizePreviewHtml(
      `<div>Safe</div><script>alert(1)</script><p onclick="alert(2)">Text</p><a href="javascript:alert(3)">Bad</a>`
    );
    expect(sanitizedPreview).not.toContain('<script>');
    expect(sanitizedPreview).not.toContain('onclick=');
    expect(sanitizedPreview).not.toContain('javascript:');

    const sanitizedExport = sanitizeHtmlForExport(
      `<button class="gemini-prompt-trigger" data-week-idx="0">Prompt</button><script>alert(1)</script>`
    );
    expect(sanitizedExport).toContain('Prompt Gemini Incluído');
    expect(sanitizedExport).not.toContain('<script>');
  });

  it('converts cm margins accurately to mm in PlanningToDocumentAdapter and keeps cm in Word fallback', async () => {
    const adapter = new PlanningToDocumentAdapter();
    const model = adapter.adapt({
      escola: 'E.E. Teste',
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '4º Bimestre',
      semanas: [],
      format: 'campinas-leste',
      margins: { top: 2.5, bottom: 2.5, left: 3.0, right: 3.0 },
    });

    expect(model.page.marginsMm).toEqual({ top: 25, bottom: 25, left: 30, right: 30 });

    const blob = documentEngine.buildWordDownloadBlob({
      escola: 'E.E. Teste',
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '4º Bimestre',
      semanas: [],
      format: 'campinas-leste',
      margins: { top: 2.5, bottom: 2.5, left: 3.0, right: 3.0 },
    });
    const text = await blob.text();
    expect(text).toContain('margin: 2.50cm 3.00cm 2.50cm 3.00cm');
  });

  it('generates full 11 weeks for 4º Bimestre and fixes "C- Estudo dirigido;" typos', () => {
    const sampleLessons = initialCurriculumData
      .filter((i) => i.disciplina === 'Matemática' && i.ano === '6º Ano' && i.bimestre === '4º Bimestre')
      .slice(0, 7);

    expect(sampleLessons.length).toBeGreaterThan(0);
    const keys = sampleLessons.map((i) => `oficial|${i.id}`);

    const result = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: keys,
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '4º Bimestre',
      planFormat: 'campinas-leste',
      uploadedDb: {},
      weeklyCustomAllocations: {},
      items: initialCurriculumData,
      schoolName: 'E.E. Modelo',
      docenteName: 'Prof. Teste',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      trabalhosDate: '18 a 22/05/2026',
      avaliacoesDate: '15 a 19/06/2026',
      sarespDate: '19/11/2026',
    });

    expect(result.fullWeeks.length).toBe(11);
    expect(result.docHtml).not.toContain('Estudo directed');
    expect(result.docHtml).toContain('C- Estudo dirigido');
  });

  it('enforces Excel workbook size and sheet count bounds', () => {
    const emptyBuf = new ArrayBuffer(8);
    expect(() => parseExcelCurriculumWorkbook(emptyBuf, MAX_EXCEL_FILE_BYTES + 1)).toThrow(/limite de 5 MB/);

    const wb = XLSX.utils.book_new();
    for (let i = 1; i <= 26; i++) {
      const ws = XLSX.utils.aoa_to_sheet([['Ano', 'Bimestre'], ['6º Ano', '4º Bimestre']]);
      XLSX.utils.book_append_sheet(wb, ws, `Sheet${i}`);
    }
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    expect(() => parseExcelCurriculumWorkbook(buf, buf.byteLength)).toThrow(/limite máximo de 25 abas/);
  });

  it('enforces hardened security policies in firestore.rules', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf-8');

    expect(rules).toContain('allow read, write: if false;');
    expect(rules).toContain('function isVerifiedUser()');
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('request.time');
    expect(rules).toContain('existing().userId == request.auth.uid');
    expect(rules).not.toMatch(/allow\s+(get|read|write)\s*:\s*if\s+true/);
  });
});
