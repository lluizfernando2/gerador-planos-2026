import { LOGO_SP_BASE64 } from '../../../data/logoSp';
import { buildAvaEfapeWeekViewData } from '../../../data/subjectMappings';
import {
  CAMPINAS_BLOOM_ITEMS,
  CAMPINAS_REFERENCES,
  CAMPINAS_STRATEGIES_LEFT,
  CAMPINAS_STRATEGIES_RIGHT,
  extractCampinasGlobalAndPriorityAEs,
  getCampinasBimestreDateRange,
  getCampinasCalendarDatesLines,
  getVerificationStrategy,
} from '../../../lib/documentGenerator';
import { getPriorityExamForSegment, stripSkillCodesFromText } from '../../curriculum/prioritySkills';
import {
  getFarolSummaryForWeek,
  getProvaPaulistaFarol,
} from '../../curriculum/provaPaulistaFarol';
import { DocumentModelData } from '../documentEngine';
import {
  DocBlock,
  DocBorderSpec,
  DocRichParagraph,
  DocTableRow,
  DocumentModel,
} from '../model/DocumentModel';
import { parseRichCellHtmlToParagraphs } from '../topicFormatting';

const NO_BORDER: DocBorderSpec = { style: 'none' };
const BLACK_1PT: DocBorderSpec = { style: 'solid', colorHex: '#000000', sizePt: 0.75 };
const BLACK_1_5PT: DocBorderSpec = { style: 'solid', colorHex: '#000000', sizePt: 1.5 };
const AMBER_1PT: DocBorderSpec = { style: 'solid', colorHex: '#D97706', sizePt: 1 };
const BLUE_1PT: DocBorderSpec = { style: 'solid', colorHex: '#1D4ED8', sizePt: 0.75 };
const DARK_BLUE_1PT: DocBorderSpec = { style: 'solid', colorHex: '#1E3A8A', sizePt: 0.75 };
const BORDERLESS = { outer: NO_BORDER, inner: NO_BORDER };

function buildTopicRichParagraphs(
  items: string[],
  options: {
    useTopicMarkers: boolean;
    fontSizePt: number;
    align?: 'left' | 'justify';
    spaceAfterPt?: number;
  }
): DocRichParagraph[] {
  const align = options.align ?? 'justify';
  const mb = options.spaceAfterPt ?? 3;
  if (items.length === 0) {
    return [{ runs: [{ text: '', fontSizePt: options.fontSizePt }], align, spaceAfterPt: mb }];
  }
  return items.map((item, idx) => {
    const clean = String(item || '').trim();
    if (options.useTopicMarkers) {
      const alreadyNum = /^(?:[•◦▪\-*]\s*)?\d+[.)]\s/.test(clean);
      return {
        runs: alreadyNum
          ? [
              { text: '• ', bold: true, fontSizePt: options.fontSizePt, colorHex: '#000000' },
              { text: clean, fontSizePt: options.fontSizePt, colorHex: '#000000' },
            ]
          : [
              { text: '• ', bold: true, fontSizePt: options.fontSizePt, colorHex: '#000000' },
              { text: `${idx + 1}. `, bold: true, fontSizePt: options.fontSizePt, colorHex: '#000000' },
              { text: clean, fontSizePt: options.fontSizePt, colorHex: '#000000' },
            ],
        align,
        indentLeftPt: 10,
        spaceAfterPt: mb,
        lineSpacing: 1.2,
      };
    }
    return {
      runs: [{ text: clean, fontSizePt: options.fontSizePt, colorHex: '#000000' }],
      align,
      spaceAfterPt: mb,
      lineSpacing: 1.2,
    };
  });
}

export class PlanningToDocumentAdapter {
  /**
   * Adapts raw planning data into a gold-standard HTML-clone DocumentModel
   * for Oficial ('campinas-leste'), Modo Oficial 1 Editável ('campinas-leste-custom'),
   * and Modelo EFAPE ('ava-efape').
   */
  public adapt(data: DocumentModelData): DocumentModel {
    const isAvaEfape = data.format === 'ava-efape';
    const academicYear = data.academicYear || '2026';
    const marginsCm = data.margins || { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 };
    const toMm = (cmVal: number | undefined, fallbackMm = 12.7) =>
      typeof cmVal === 'number' && Number.isFinite(cmVal) && cmVal >= 0
        ? Math.round(cmVal * 100) / 10
        : fallbackMm;

    const diretoriaTrim = (data.diretoria || '').trim();
    const escolaTrim = (data.escola || '').trim();
    const docenteTrim = (data.docente || '').trim();

    const model: DocumentModel = {
      metadata: {
        title: `Plano de Ensino ${academicYear} - ${data.componente}`,
        docente: docenteTrim,
        escola: escolaTrim,
        componente: data.componente || 'Componente Curricular',
        serie: data.serie || 'Ano/Série',
        bimestre: data.bimestre || 'Bimestre',
        format: data.format,
        createdAt: new Date().toISOString(),
      },
      page: {
        paperSize: 'A4',
        widthMm: 210,
        heightMm: 297,
        orientation: 'portrait',
        marginsMm: {
          top: toMm(marginsCm.top),
          bottom: toMm(marginsCm.bottom),
          left: toMm(marginsCm.left),
          right: toMm(marginsCm.right),
        },
      },
      header: {
        schoolName: escolaTrim,
        regionalDirectorate: diretoriaTrim,
        stateTitle: 'SECRETARIA DE ESTADO DA EDUCAÇÃO DE SÃO PAULO',
        showLogo: true,
        hideRunningHeader: true,
      },
      footer: {
        showPageNumbers: !isAvaEfape,
        leftText: `Currículo Priorizado · SEDUC-SP (${academicYear})`,
        rightText: 'Documento Pedagógico Oficial',
        hideRunningFooter: isAvaEfape,
      },
      styles: {
        fontFamily: 'Cambria',
        baseFontSizePt: 10,
        primaryColorHex: isAvaEfape ? '#1B365D' : '#000000',
        lineSpacing: 1.15,
      },
      blocks: [],
    };

    if (isAvaEfape) {
      model.blocks = this.buildAvaEfapeBlocks(data);
    } else {
      model.blocks = this.buildCampinasLesteBlocks(data);
    }

    return model;
  }

  private buildCampinasLesteBlocks(data: DocumentModelData): DocBlock[] {
    const blocks: DocBlock[] = [];
    const academicYear = data.academicYear || '2026';
    const opts = data.displayOptions;
    const showCalendarDates = opts ? opts.showCalendarDates !== false : true;
    const highlightPrioritySkills = opts ? opts.highlightPrioritySkills !== false : true;
    const includeSkillCodes = opts ? opts.includeSkillCodes !== false : true;
    const useTopicMarkers = opts ? opts.useTopicMarkersAndNumbering !== false : true;
    const showBloomReference = opts ? opts.showBloomReference !== false : true;
    const showStrategiesLegend = opts ? opts.showStrategiesLegend !== false : true;
    const showReferences = opts ? opts.showReferences !== false : true;
    const showProvaPaulistaFarol = opts ? opts.showProvaPaulistaFarol !== false : true;
    const examName = getPriorityExamForSegment(data.segmento);
    const farol = showProvaPaulistaFarol
      ? getProvaPaulistaFarol(data.componente, data.serie, data.bimestre, academicYear)
      : null;

    const diretoriaUpper = (data.diretoria || '').trim().toUpperCase();
    const escolaUpper = (data.escola || '').trim().toUpperCase();
    const docenteUpper = (data.docente || '').trim().toUpperCase();
    const segmentoUpper = (data.segmento || '').toUpperCase();
    const componenteUpper = (data.componente || '').toUpperCase();
    const serieUpper = (data.serie || '').toUpperCase();
    const bimestreRange = getCampinasBimestreDateRange(data.bimestre, academicYear);
    const calendarInfo = getCampinasCalendarDatesLines(data.bimestre, academicYear);

    // 1. Borderless SP Logo + Institutional Header
    const headerParagraphs: DocRichParagraph[] = [
      {
        runs: [
          {
            text: 'SECRETARIA DE ESTADO DA EDUCAÇÃO DE SÃO PAULO',
            bold: true,
            fontSizePt: 9.5,
            colorHex: '#000000',
          },
        ],
        align: 'center',
        spaceAfterPt: diretoriaUpper || escolaUpper ? 2 : 0,
      },
    ];
    if (diretoriaUpper) {
      headerParagraphs.push({
        runs: [
          {
            text: diretoriaUpper,
            fontSizePt: 8.5,
            colorHex: '#000000',
          },
        ],
        align: 'center',
        spaceAfterPt: escolaUpper ? 2 : 0,
      });
    }
    if (escolaUpper) {
      headerParagraphs.push({
        runs: [
          {
            text: escolaUpper,
            bold: true,
            fontSizePt: 10,
            colorHex: '#000000',
          },
        ],
        align: 'center',
        spaceAfterPt: 0,
      });
    }

    blocks.push({
      type: 'table',
      colWidthsPercent: [28, 72],
      borders: BORDERLESS,
      spaceAfterPt: 4,
      rows: [
        {
          cantSplit: true,
          cells: [
            {
              text: '',
              image: {
                base64DataUri: LOGO_SP_BASE64,
                widthPt: 112,
                align: 'left',
              },
              verticalAlign: 'center',
              paddingPt: { top: 0, bottom: 0, left: 0, right: 6 },
            },
            {
              text: '',
              verticalAlign: 'center',
              align: 'center',
              paddingPt: { top: 0, bottom: 0, left: 4, right: 0 },
              paragraphs: headerParagraphs,
            },
          ],
        },
      ],
    });

    // 2. SP State Accent Line (#A31515)
    blocks.push({
      type: 'divider',
      colorHex: '#A31515',
      sizePt: 2.5,
      spaceBeforePt: 0,
      spaceAfterPt: 8,
    });

    // 3. Yellow Identification Table (#FFC000, 6 rows, 3 cols)
    const datesParagraphs: DocRichParagraph[] = showCalendarDates
      ? [
          {
            runs: [{ text: 'Datas:', bold: true, fontSizePt: 9.5, colorHex: '#000000' }],
            align: 'left',
            spaceAfterPt: 1.5,
          },
          ...calendarInfo.lines.map((line) => ({
            runs: [
              {
                text: line,
                bold: line === 'Datas:',
                fontSizePt: 9,
                colorHex: '#000000',
              },
            ],
            align: 'left' as const,
            spaceAfterPt: 1,
            lineSpacing: 1.15,
          })),
        ]
      : [
          {
            runs: [{ text: calendarInfo.weeksLabel, bold: true, fontSizePt: 9.5, colorHex: '#000000' }],
            align: 'left',
            spaceAfterPt: 0,
          },
        ];

    const idRows: DocTableRow[] = [
      {
        cantSplit: true,
        cells: [
          {
            text: escolaUpper || 'Unidade Escolar: ',
            bold: true,
            align: 'center',
            colSpan: 3,
            backgroundColorHex: '#FFC000',
            textColorHex: '#000000',
            fontSizePt: 10.5,
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
          },
        ],
      },
      {
        cantSplit: true,
        cells: [
          {
            text: 'PLANO DE ENSINO COM DESENVOLVIMENTO DO PLANO DE AULA',
            bold: true,
            align: 'center',
            colSpan: 3,
            backgroundColorHex: '#FFC000',
            textColorHex: '#000000',
            fontSizePt: 10.5,
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
          },
        ],
      },
      {
        cantSplit: true,
        cells: [
          {
            text: '',
            backgroundColorHex: '#FFC000',
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            paragraphs: [
              {
                runs: [
                  { text: 'Curso: ', bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                  { text: segmentoUpper, fontSizePt: 9.5, colorHex: '#000000' },
                ],
                align: 'left',
                spaceAfterPt: 0,
              },
            ],
          },
          {
            text: '',
            colSpan: 2,
            backgroundColorHex: '#FFC000',
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            paragraphs: [
              {
                runs: [
                  { text: 'Componente Curricular: ', bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                  { text: componenteUpper, fontSizePt: 9.5, colorHex: '#000000' },
                ],
                align: 'left',
                spaceAfterPt: 0,
              },
            ],
          },
        ],
      },
      {
        cantSplit: true,
        cells: [
          {
            text: '',
            backgroundColorHex: '#FFC000',
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            paragraphs: [
              {
                runs: [
                  { text: 'Docente: ', bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                  { text: docenteUpper, fontSizePt: 9.5, colorHex: '#000000' },
                ],
                align: 'left',
                spaceAfterPt: 0,
              },
            ],
          },
          {
            text: '',
            backgroundColorHex: '#FFC000',
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            paragraphs: [
              {
                runs: [
                  { text: 'Ano Letivo: ', bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                  { text: academicYear, fontSizePt: 9.5, colorHex: '#000000' },
                ],
                align: 'left',
                spaceAfterPt: 0,
              },
            ],
          },
          {
            text: '',
            backgroundColorHex: '#FFC000',
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            paragraphs: [
              {
                runs: [
                  { text: 'Bimestre: ', bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                  { text: bimestreRange, fontSizePt: 9.5, colorHex: '#000000' },
                ],
                align: 'left',
                spaceAfterPt: 0,
              },
            ],
          },
        ],
      },
      {
        cantSplit: true,
        cells: [
          {
            text: '',
            colSpan: 2,
            backgroundColorHex: '#FFC000',
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            paragraphs: [
              {
                runs: [
                  { text: 'Ano/Série: ', bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                  { text: serieUpper, fontSizePt: 9.5, colorHex: '#000000' },
                ],
                align: 'left',
                spaceAfterPt: 0,
              },
            ],
          },
          {
            text: ' ',
            backgroundColorHex: '#FFC000',
            fontSizePt: 9,
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
          },
        ],
      },
      {
        cantSplit: true,
        cells: [
          {
            text: '',
            colSpan: 3,
            backgroundColorHex: '#FFC000',
            paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            paragraphs: datesParagraphs,
          },
        ],
      },
    ];

    blocks.push({
      type: 'table',
      colWidthsPercent: [50, 25, 25],
      borders: { outer: BLACK_1_5PT, inner: BLACK_1PT },
      spaceAfterPt: 8,
      rows: idRows,
    });

    // 4. Section 1 Cyan Banner: PLANO DE ENSINO – BASE GUIA PRIORIZADO
    blocks.push({
      type: 'table',
      colWidthsPercent: [100],
      borders: { outer: BLACK_1PT, inner: BLACK_1PT },
      spaceAfterPt: 4,
      rows: [
        {
          cantSplit: true,
          cells: [
            {
              text: 'PLANO DE ENSINO – BASE GUIA PRIORIZADO',
              bold: true,
              align: 'center',
              backgroundColorHex: '#00B0F0',
              textColorHex: '#000000',
              fontSizePt: 10.5,
              paddingPt: { top: 4, bottom: 4, left: 6, right: 6 },
            },
          ],
        },
      ],
    });

    // 5. Global Aprendizagens Essenciais (AE) do Bimestre Table
    const { globalAEs, priorityGlobalAEs, prioritySummaryMap, priorityWeeksCount } =
      extractCampinasGlobalAndPriorityAEs(data.semanas, data.segmento, data.componente, {
        hasDisplayOptions: true,
        showPriorityHighlights: highlightPrioritySkills,
        includeSkillCodes,
      });

    const globalAeParagraphs: DocRichParagraph[] = [
      {
        runs: [
          {
            text: 'APRENDIZAGENS ESSENCIAIS (AE) DO BIMESTRE:',
            bold: true,
            fontSizePt: 10,
            colorHex: '#002060',
          },
        ],
        align: 'left',
        spaceAfterPt: 4,
      },
    ];

    if (globalAEs.length === 0) {
      globalAeParagraphs.push({
        runs: [{ text: 'Conforme detalhado no cronograma semanal.', fontSizePt: 9.5, colorHex: '#000000' }],
        align: 'justify',
        spaceAfterPt: 0,
      });
    } else {
      globalAEs.forEach((ae, idx) => {
        const isPriority = highlightPrioritySkills && priorityGlobalAEs.has(ae);
        const badgeLabel = examName === 'Provão Paulista' ? '★ Provão Paulista' : '★ SARESP';
        const runs = [];
        if (useTopicMarkers) {
          runs.push(
            { text: '• ', bold: true, fontSizePt: 9.5, colorHex: '#000000' },
            { text: `${idx + 1}. `, bold: true, fontSizePt: 9.5, colorHex: '#000000' }
          );
        }
        if (isPriority) {
          runs.push({
            text: ` ${badgeLabel} `,
            bold: true,
            fontSizePt: 8,
            colorHex: '#92400E',
            shadingHex: '#FEF3C7',
            borderHex: '#F59E0B',
          });
          runs.push({ text: ' ', fontSizePt: 9.5 });
        }
        runs.push({ text: ae, fontSizePt: 9.5, colorHex: '#000000' });

        globalAeParagraphs.push({
          runs,
          align: 'justify',
          indentLeftPt: useTopicMarkers ? 10 : 0,
          spaceAfterPt: 3,
          lineSpacing: 1.18,
          shadingHex: isPriority ? '#FFFBEB' : undefined,
          borderLeft: isPriority ? { colorHex: '#D97706', sizePt: 2.5 } : undefined,
        });
      });
    }

    blocks.push({
      type: 'table',
      colWidthsPercent: [100],
      borders: { outer: BLACK_1PT, inner: BLACK_1PT },
      spaceAfterPt: 8,
      rows: [
        {
          cantSplit: false,
          cells: [
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: { top: 5, bottom: 5, left: 6, right: 6 },
              paragraphs: globalAeParagraphs,
            },
          ],
        },
      ],
    });

    // 6. Priority Skills Summary Box (SARESP / Provão Paulista)
    if (highlightPrioritySkills && prioritySummaryMap.size > 0) {
      const headerLabel =
        examName === 'Provão Paulista'
          ? '★ HABILIDADES PRIORITÁRIAS PARA O PROVÃO PAULISTA / ENEM (ENSINO MÉDIO)'
          : '★ HABILIDADES PRIORITÁRIAS PARA O SARESP (ANOS FINAIS)';

      const bodyParagraphs: DocRichParagraph[] = [
        {
          runs: [
            { text: 'Resumo do bimestre: ', bold: true, fontSizePt: 9, colorHex: '#78350F' },
            {
              text: `${prioritySummaryMap.size} habilidade(s) prioritária(s) identificada(s) nos planos oficiais${
                priorityWeeksCount > 0 ? ` · presente(s) em ${priorityWeeksCount} semana(s)` : ''
              }.`,
              fontSizePt: 9,
              colorHex: '#78350F',
            },
          ],
          align: 'left',
          spaceAfterPt: 4,
        },
      ];

      Array.from(prioritySummaryMap.values()).forEach((item, idx) => {
        const runs = [];
        if (useTopicMarkers) {
          runs.push(
            { text: '• ', bold: true, fontSizePt: 9, colorHex: '#1F2937' },
            { text: `${idx + 1}. `, bold: true, fontSizePt: 9, colorHex: '#1F2937' }
          );
        }
        if (includeSkillCodes && item.code) {
          runs.push({ text: `${item.code}: `, bold: true, fontSizePt: 9, colorHex: '#1F2937' });
        }
        runs.push({
          text: item.description || item.focus || '',
          fontSizePt: 9,
          colorHex: '#1F2937',
        });
        if (item.focus && item.description && item.description !== item.focus) {
          runs.push({ text: ` (${item.focus})`, fontSizePt: 9, colorHex: '#92400E' });
        }
        bodyParagraphs.push({
          runs,
          align: 'justify',
          indentLeftPt: useTopicMarkers ? 10 : 0,
          spaceAfterPt: 2.5,
          lineSpacing: 1.18,
        });
      });

      blocks.push({
        type: 'table',
        colWidthsPercent: [100],
        borders: { outer: AMBER_1PT, inner: AMBER_1PT },
        spaceAfterPt: 8,
        rows: [
          {
            cantSplit: true,
            cells: [
              {
                text: headerLabel,
                bold: true,
                align: 'left',
                backgroundColorHex: '#FEF3C7',
                textColorHex: '#78350F',
                fontSizePt: 9.5,
                paddingPt: { top: 4, bottom: 4, left: 6, right: 6 },
              },
            ],
          },
          {
            cantSplit: false,
            cells: [
              {
                text: '',
                backgroundColorHex: '#FFFBEB',
                paddingPt: { top: 5, bottom: 5, left: 6, right: 6 },
                paragraphs: bodyParagraphs,
              },
            ],
          },
        ],
      });
    }

    // 6b. Farol da Prova Paulista (Official SEDUC-SP)
    if (farol) {
      const farolRows: DocTableRow[] = [
        {
          cantSplit: true,
          cells: [
            {
              text: `FAROL DA PROVA PAULISTA – ${farol.disciplina.toUpperCase()} · ${farol.serie.toUpperCase()} · ${farol.bimestre.toUpperCase()} (${farol.totalQuestoes} QUESTÕES)`,
              bold: true,
              align: 'left',
              colSpan: 3,
              backgroundColorHex: '#1E3A8A',
              textColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: { top: 4, bottom: 4, left: 6, right: 6 },
              borders: {
                top: DARK_BLUE_1PT,
                bottom: DARK_BLUE_1PT,
                left: DARK_BLUE_1PT,
                right: DARK_BLUE_1PT,
              },
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: '',
              colSpan: 3,
              backgroundColorHex: '#EFF6FF',
              paddingPt: { top: 3.5, bottom: 3.5, left: 6, right: 6 },
              paragraphs: [
                {
                  runs: [
                    { text: 'Alinhamento: ', bold: true, fontSizePt: 8.5, colorHex: '#1E3A8A' },
                    {
                      text: `${farol.alinhamentoExame}. Priorize as Aprendizagens Essenciais com maior número de questões e verifique as aulas indicadas antes da aplicação${
                        academicYear !== '2027' ? ' (Referência: Guia Oficial SEDUC-SP 2027)' : ''
                      }.`,
                      fontSizePt: 8.5,
                      colorHex: '#1E3A8A',
                    },
                  ],
                  align: 'left',
                  spaceAfterPt: 0,
                  lineSpacing: 1.15,
                },
              ],
            },
          ],
        },
        {
          isHeader: true,
          cantSplit: true,
          cells: [
            {
              text: 'AE / Peso',
              bold: true,
              align: 'center',
              backgroundColorHex: '#DBEAFE',
              textColorHex: '#1E3A8A',
              fontSizePt: 8.5,
              paddingPt: { top: 3.5, bottom: 3.5, left: 4, right: 4 },
            },
            {
              text: 'Aprendizagem Essencial e Descritores',
              bold: true,
              align: 'left',
              backgroundColorHex: '#DBEAFE',
              textColorHex: '#1E3A8A',
              fontSizePt: 8.5,
              paddingPt: { top: 3.5, bottom: 3.5, left: 5, right: 5 },
            },
            {
              text: 'Conteúdos Avaliados e Aulas',
              bold: true,
              align: 'left',
              backgroundColorHex: '#DBEAFE',
              textColorHex: '#1E3A8A',
              fontSizePt: 8.5,
              paddingPt: { top: 3.5, bottom: 3.5, left: 5, right: 5 },
            },
          ],
        },
      ];

      for (const bloco of farol.blocos) {
        const qLabel = bloco.questoes === 1 ? '1 questão' : `${bloco.questoes} questões`;
        const descParagraphs: DocRichParagraph[] = [
          {
            runs: [{ text: bloco.descricao, fontSizePt: 8.5, colorHex: '#1F2937' }],
            align: 'justify',
            spaceAfterPt: includeSkillCodes && bloco.descritores.length > 0 ? 3 : 0,
            lineSpacing: 1.15,
          },
        ];
        if (includeSkillCodes && bloco.descritores.length > 0) {
          const pillRuns = [];
          bloco.descritores.forEach((d, dIdx) => {
            if (dIdx > 0) pillRuns.push({ text: ' ', fontSizePt: 7.5 });
            pillRuns.push({
              text: ` ${d} `,
              bold: true,
              fontSizePt: 7.5,
              colorHex: '#1E3A8A',
              shadingHex: '#DBEAFE',
              borderHex: '#93C5FD',
            });
          });
          descParagraphs.push({
            runs: pillRuns,
            align: 'left',
            spaceAfterPt: 0,
          });
        }

        const contentParagraphs: DocRichParagraph[] = bloco.conteudos.map((c, cIdx) => {
          const aulaPrefix = c.lessonNums.length === 1 ? 'Aula' : 'Aulas';
          const runs = [];
          if (useTopicMarkers) {
            runs.push(
              { text: '• ', bold: true, fontSizePt: 8.5, colorHex: '#1F2937' },
              { text: `${cIdx + 1}. `, bold: true, fontSizePt: 8.5, colorHex: '#1F2937' }
            );
          }
          runs.push(
            { text: `${c.conteudoAvaliado} `, fontSizePt: 8.5, colorHex: '#1F2937' },
            { text: `(${aulaPrefix} ${c.aulas})`, bold: true, fontSizePt: 8.5, colorHex: '#1E3A8A' }
          );
          return {
            runs,
            align: 'justify' as const,
            indentLeftPt: useTopicMarkers ? 8 : 0,
            spaceAfterPt: cIdx < bloco.conteudos.length - 1 ? 2 : 0,
            lineSpacing: 1.15,
          };
        });

        farolRows.push({
          cantSplit: true,
          cells: [
            {
              text: '',
              backgroundColorHex: '#EFF6FF',
              verticalAlign: 'top',
              paddingPt: { top: 4, bottom: 4, left: 4, right: 4 },
              paragraphs: [
                {
                  runs: [{ text: bloco.aeCode, bold: true, fontSizePt: 9, colorHex: '#1E3A8A' }],
                  align: 'center',
                  spaceAfterPt: 1.5,
                },
                {
                  runs: [{ text: qLabel, fontSizePt: 8, colorHex: '#1E3A8A' }],
                  align: 'center',
                  spaceAfterPt: 0,
                },
              ],
            },
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              verticalAlign: 'top',
              paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
              paragraphs: descParagraphs,
            },
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              verticalAlign: 'top',
              paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
              paragraphs: contentParagraphs,
            },
          ],
        });
      }

      blocks.push({
        type: 'table',
        colWidthsPercent: [15, 35, 50],
        borders: { outer: BLUE_1PT, inner: BLUE_1PT },
        spaceAfterPt: 8,
        rows: farolRows,
      });
    }

    // 7. Taxonomia de Bloom Reference Table (#00B0F0 header)
    if (showBloomReference) {
      blocks.push({
        type: 'table',
        colWidthsPercent: [100],
        borders: { outer: BLACK_1PT, inner: BLACK_1PT },
        spaceAfterPt: 8,
        rows: [
          {
            cantSplit: true,
            cells: [
              {
                text: 'Taxonomia de Bloom',
                bold: true,
                align: 'left',
                backgroundColorHex: '#00B0F0',
                textColorHex: '#000000',
                fontSizePt: 10.5,
                paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
              },
            ],
          },
          {
            cantSplit: true,
            cells: [
              {
                text: '',
                backgroundColorHex: '#FFFFFF',
                paddingPt: { top: 6, bottom: 6, left: 6, right: 6 },
                paragraphs: CAMPINAS_BLOOM_ITEMS.map((item, idx) => ({
                  runs: [
                    { text: `${item.title} `, bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                    { text: item.verbs, fontSizePt: 9.5, colorHex: '#000000' },
                  ],
                  align: 'justify' as const,
                  spaceAfterPt: idx < CAMPINAS_BLOOM_ITEMS.length - 1 ? 4 : 0,
                  lineSpacing: 1.15,
                })),
              },
            ],
          },
        ],
      });
    }

    // 8. ESTRATÉGIA/METODOLOGIAS Table (#00B0F0 header, 2 cols [50, 50])
    if (showStrategiesLegend) {
      blocks.push({
        type: 'table',
        colWidthsPercent: [50, 50],
        borders: { outer: BLACK_1PT, inner: BLACK_1PT },
        spaceAfterPt: 8,
        rows: [
          {
            cantSplit: true,
            cells: [
              {
                text: 'ESTRATÉGIA/METODOLOGIAS',
                bold: true,
                align: 'left',
                colSpan: 2,
                backgroundColorHex: '#00B0F0',
                textColorHex: '#000000',
                fontSizePt: 10.5,
                paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
              },
            ],
          },
          {
            cantSplit: true,
            cells: [
              {
                text: '',
                backgroundColorHex: '#FFFFFF',
                paddingPt: { top: 6, bottom: 6, left: 6, right: 6 },
                paragraphs: CAMPINAS_STRATEGIES_LEFT.map((st, idx) => ({
                  runs: [
                    { text: `${st.code} `, bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                    { text: st.text, fontSizePt: 9.5, colorHex: '#000000' },
                  ],
                  align: 'justify' as const,
                  spaceAfterPt: idx < CAMPINAS_STRATEGIES_LEFT.length - 1 ? 3 : 0,
                  lineSpacing: 1.15,
                })),
              },
              {
                text: '',
                backgroundColorHex: '#FFFFFF',
                paddingPt: { top: 6, bottom: 6, left: 6, right: 6 },
                paragraphs: CAMPINAS_STRATEGIES_RIGHT.map((st, idx) => ({
                  runs: [
                    { text: `${st.code} `, bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                    { text: st.text, fontSizePt: 9.5, colorHex: '#000000' },
                  ],
                  align: 'justify' as const,
                  spaceAfterPt: idx < CAMPINAS_STRATEGIES_RIGHT.length - 1 ? 3 : 0,
                  lineSpacing: 1.15,
                })),
              },
            ],
          },
        ],
      });
    }

    // 9. Section 2 Cyan Banner: PLANO DE AULA SEMANAL
    blocks.push({
      type: 'table',
      colWidthsPercent: [100],
      borders: { outer: BLACK_1PT, inner: BLACK_1PT },
      spaceAfterPt: 8,
      rows: [
        {
          cantSplit: true,
          cells: [
            {
              text: 'PLANO DE AULA SEMANAL',
              bold: true,
              align: 'center',
              backgroundColorHex: '#00B0F0',
              textColorHex: '#000000',
              fontSizePt: 10.5,
              paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
            },
          ],
        },
      ],
    });

    // 10. Weekly Tables (exact 2-column gold-standard structure)
    data.semanas.forEach((s, idx) => {
      const cleanConteudos = String(s.conteudos || '')
        .replace(/atividade\s+verificadora(\s+de\s+aprendizagem)?/gi, '')
        .replace(/Atividade\s+Verificadora(\s+de\s+Aprendizagem)?/gi, '')
        .replace(/<li[^>]*>\s*(?::\s*)?<\/li>/gi, '')
        .trim();

      const estrategiaVerificacaoTexto =
        s.estrategia_verificacao ||
        getVerificationStrategy(
          cleanConteudos ? cleanConteudos.toLowerCase() : '',
          s.estrategia || '',
          idx
        );

      let aeHtml = String(s.ae || '');
      let bloomHtml = String(s.acoes_bloom || '');
      if (!highlightPrioritySkills) {
        aeHtml = aeHtml.replace(
          /<span[^>]*>★\s*Prioritária\s+(?:SARESP|Provão Paulista)<\/span>\s*/gi,
          ''
        );
        aeHtml = aeHtml.replace(/★\s*Prioritária\s+(?:SARESP|Provão Paulista)\s*/gi, '');
      }
      if (!includeSkillCodes) {
        aeHtml = stripSkillCodesFromText(aeHtml);
        bloomHtml = stripSkillCodesFromText(bloomHtml);
      }

      const cellPad = { top: 4.5, bottom: 4.5, left: 5.5, right: 5.5 };
      const hdrPad = { top: 4, bottom: 4, left: 5.5, right: 5.5 };

      const weekRows: DocTableRow[] = [
        {
          isHeader: true,
          cantSplit: true,
          cells: [
            {
              text: 'Plano de Aula',
              bold: true,
              align: 'center',
              colSpan: 2,
              backgroundColorHex: '#00B0F0',
              textColorHex: '#000000',
              fontSizePt: 10.5,
              paddingPt: hdrPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: `Período: ${s.periodo || ''}`,
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
            {
              text: `Aula(s) material digital: ${s.aulas_escopo || ''}`,
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
          ],
        },
        {
          cantSplit: true,
          heightPt: 4,
          cells: [
            {
              text: '',
              backgroundColorHex: '#000000',
              fontSizePt: 1,
              paddingPt: { top: 0, bottom: 0, left: 0, right: 0 },
            },
            {
              text: '',
              backgroundColorHex: '#000000',
              fontSizePt: 1,
              paddingPt: { top: 0, bottom: 0, left: 0, right: 0 },
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'Aprendizagem Essencial (AE) ⬇️',
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
            {
              text: 'Ações Tax. Bloom / Habilidades priorizadas ⬇️',
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: cellPad,
              paragraphs: parseRichCellHtmlToParagraphs(aeHtml, {
                useMarkersAndNumbering: useTopicMarkers,
                baseFontSizePt: 9.5,
                defaultAlign: 'justify',
                splitPlainSemicolons: true,
                lineSpacing: 1.18,
              }),
            },
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: cellPad,
              paragraphs: parseRichCellHtmlToParagraphs(bloomHtml, {
                useMarkersAndNumbering: useTopicMarkers,
                baseFontSizePt: 9.5,
                defaultAlign: 'justify',
                splitPlainSemicolons: true,
                lineSpacing: 1.18,
              }),
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'Conteúdo ⬇️',
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
            {
              text: 'Metodologia/Estratégia ⬇️',
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: cellPad,
              paragraphs: parseRichCellHtmlToParagraphs(cleanConteudos, {
                useMarkersAndNumbering: useTopicMarkers,
                baseFontSizePt: 9.5,
                defaultAlign: 'justify',
                splitPlainSemicolons: true,
                lineSpacing: 1.18,
              }),
            },
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: cellPad,
              paragraphs: parseRichCellHtmlToParagraphs(String(s.estrategia || ''), {
                useMarkersAndNumbering: useTopicMarkers,
                baseFontSizePt: 9.5,
                defaultAlign: 'justify',
                splitPlainSemicolons: false,
                lineSpacing: 1.18,
              }),
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'Estratégia de verificação / Parada Intencional ⬇️',
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
            {
              text: 'Avaliação ⬇️',
              bold: true,
              align: 'left',
              backgroundColorHex: '#FFFFFF',
              textColorHex: '#000000',
              fontSizePt: 9.5,
              paddingPt: hdrPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: cellPad,
              paragraphs: [
                {
                  runs: [{ text: estrategiaVerificacaoTexto, fontSizePt: 9.5, colorHex: '#000000' }],
                  align: 'justify',
                  spaceAfterPt: 0,
                  lineSpacing: 1.18,
                },
              ],
            },
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: cellPad,
              paragraphs: (() => {
                const avParas = parseRichCellHtmlToParagraphs(String(s.avaliacao || ''), {
                  useMarkersAndNumbering: useTopicMarkers,
                  baseFontSizePt: 9.5,
                  defaultAlign: 'justify',
                  splitPlainSemicolons: false,
                  lineSpacing: 1.18,
                });
                const weekFarol = farol ? getFarolSummaryForWeek(farol, s.lessons) : null;
                if (weekFarol) {
                  avParas.push({
                    runs: [
                      { text: 'Farol Prova Paulista: ', bold: true, fontSizePt: 8.5, colorHex: '#1E3A8A' },
                      { text: weekFarol.shortText, fontSizePt: 8.5, colorHex: '#1E3A8A' },
                    ],
                    align: 'left',
                    spaceBeforePt: 4,
                    spaceAfterPt: 0,
                    lineSpacing: 1.18,
                    shadingHex: '#EFF6FF',
                    borderLeft: { colorHex: '#1D4ED8', sizePt: 2.5 },
                  });
                }
                return avParas;
              })(),
            },
          ],
        },
      ];

      blocks.push({
        type: 'table',
        colWidthsPercent: [50, 50],
        borders: { outer: BLACK_1PT, inner: BLACK_1PT },
        spaceAfterPt: 8,
        cantSplit: true,
        rows: weekRows,
      });
    });

    // 11. REFERÊNCIAS Table (#FFC000 header)
    if (showReferences) {
      blocks.push({
        type: 'table',
        colWidthsPercent: [100],
        borders: { outer: BLACK_1PT, inner: BLACK_1PT },
        spaceAfterPt: 4,
        rows: [
          {
            cantSplit: true,
            cells: [
              {
                text: 'REFERÊNCIAS',
                bold: true,
                align: 'left',
                backgroundColorHex: '#FFC000',
                textColorHex: '#000000',
                fontSizePt: 10.5,
                paddingPt: { top: 4, bottom: 4, left: 5, right: 5 },
              },
            ],
          },
          {
            cantSplit: true,
            cells: [
              {
                text: '',
                backgroundColorHex: '#FFFFFF',
                paddingPt: { top: 6, bottom: 6, left: 6, right: 6 },
                paragraphs: CAMPINAS_REFERENCES.map((ref, idx) => ({
                  runs: [
                    { text: ref.prefix, fontSizePt: 9.5, colorHex: '#000000' },
                    { text: ref.bold, bold: true, fontSizePt: 9.5, colorHex: '#000000' },
                    { text: ref.suffix, fontSizePt: 9.5, colorHex: '#000000' },
                  ],
                  align: 'justify' as const,
                  spaceAfterPt: idx < CAMPINAS_REFERENCES.length - 1 ? 4 : 0,
                  lineSpacing: 1.15,
                })),
              },
            ],
          },
        ],
      });
    }

    return blocks;
  }

  private buildAvaEfapeBlocks(data: DocumentModelData): DocBlock[] {
    const blocks: DocBlock[] = [];
    const academicYear = data.academicYear || '2026';
    const opts = data.displayOptions;
    const useTopicMarkers = opts ? opts.useTopicMarkersAndNumbering !== false : true;
    const includeSkillCodes = opts ? opts.includeSkillCodes !== false : true;

    const sectionTable = (
      title: string,
      paragraphs: DocRichParagraph[]
    ): DocBlock => ({
      type: 'table',
      colWidthsPercent: [100],
      borders: { outer: BLACK_1PT, inner: BLACK_1PT },
      spaceAfterPt: 6,
      rows: [
        {
          isHeader: true,
          cantSplit: true,
          cells: [
            {
              text: title.toUpperCase(),
              bold: true,
              align: 'left',
              backgroundColorHex: '#F9FAFB',
              textColorHex: '#000000',
              fontSizePt: 9,
              paddingPt: { top: 3.5, bottom: 3.5, left: 6, right: 6 },
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: '',
              backgroundColorHex: '#FFFFFF',
              paddingPt: { top: 5, bottom: 5, left: 6, right: 6 },
              paragraphs,
            },
          ],
        },
      ],
    });

    data.semanas.forEach((week, weekIdx) => {
      if (weekIdx > 0) {
        blocks.push({ type: 'pageBreak' });
      }

      const v = buildAvaEfapeWeekViewData(
        data.escola,
        data.docente,
        data.segmento,
        data.componente,
        data.serie,
        data.bimestre,
        week,
        weekIdx,
        academicYear,
        opts,
        data.diretoria
      );

      // 1. Borderless SP Logo + AVA-EFAPE Institutional Header
      const efapeHeaderParagraphs: DocRichParagraph[] = [
        {
          runs: [
            {
              text: 'GOVERNO DO ESTADO DE SÃO PAULO — SECRETARIA DA EDUCAÇÃO',
              bold: true,
              fontSizePt: 9.5,
              colorHex: '#1A1A1A',
            },
          ],
          align: 'center',
          spaceAfterPt: 2,
        },
        {
          runs: [
            {
              text: 'AMBIENTE VIRTUAL DE APRENDIZAGEM — AVA-EFAPE',
              bold: true,
              fontSizePt: 9.5,
              colorHex: '#1B365D',
            },
          ],
          align: 'center',
          spaceAfterPt: 2,
        },
      ];
      if (v.diretoriaText) {
        efapeHeaderParagraphs.push({
          runs: [
            {
              text: v.diretoriaText.toUpperCase(),
              fontSizePt: 8.5,
              colorHex: '#334155',
            },
          ],
          align: 'center',
          spaceAfterPt: 2,
        });
      }
      efapeHeaderParagraphs.push({
        runs: [
          {
            text: 'Plano de Aula Semanal Integrado ao Componente Curricular Priorizado',
            fontSizePt: 8.5,
            colorHex: '#555555',
          },
        ],
        align: 'center',
        spaceAfterPt: 0,
      });

      blocks.push({
        type: 'table',
        colWidthsPercent: [24, 76],
        borders: BORDERLESS,
        spaceAfterPt: 3,
        rows: [
          {
            cantSplit: true,
            cells: [
              {
                text: '',
                image: { base64DataUri: LOGO_SP_BASE64, widthPt: 100, align: 'left' },
                verticalAlign: 'center',
                paddingPt: { top: 0, bottom: 0, left: 0, right: 6 },
              },
              {
                text: '',
                verticalAlign: 'center',
                align: 'center',
                paddingPt: { top: 0, bottom: 0, left: 4, right: 0 },
                paragraphs: efapeHeaderParagraphs,
              },
            ],
          },
        ],
      });

      // 2. SP State Accent Line (#DE2728)
      blocks.push({
        type: 'divider',
        colorHex: '#DE2728',
        sizePt: 2.5,
        spaceBeforePt: 0,
        spaceAfterPt: 6,
      });

      // 3. Title + Subtitle
      blocks.push({
        type: 'paragraph',
        text: `PLANO DE AULA SEMANAL — PERÍODO DE REALIZAÇÃO: ${v.periodo}`.toUpperCase(),
        bold: true,
        align: 'center',
        fontSizePt: 11.5,
        colorHex: '#1B365D',
        spaceAfterPt: 2,
      });
      blocks.push({
        type: 'paragraph',
        text: `Material Oficial de Apoio Pedagógico Seduc-SP (Referencial ${v.academicYear})`,
        italic: true,
        align: 'center',
        fontSizePt: 8.5,
        colorHex: '#444444',
        spaceAfterPt: 8,
      });

      // 4. Optional Priority Banner (#FEF3C7 / #D97706)
      if (v.hasPriorityWeek && v.priorityBannerText) {
        blocks.push({
          type: 'table',
          colWidthsPercent: [100],
          borders: {
            outer: AMBER_1PT,
            inner: AMBER_1PT,
            left: { style: 'solid', colorHex: '#D97706', sizePt: 3 },
          },
          spaceAfterPt: 6,
          rows: [
            {
              cantSplit: true,
              cells: [
                {
                  text: v.priorityBannerText,
                  bold: true,
                  align: 'left',
                  backgroundColorHex: '#FEF3C7',
                  textColorHex: '#78350F',
                  fontSizePt: 9,
                  paddingPt: { top: 4, bottom: 4, left: 7, right: 7 },
                },
              ],
            },
          ],
        });
      }

      // 5. Table 1: Identificação (4 cols: 25/35/20/20)
      const labelPad = { top: 3.5, bottom: 3.5, left: 5, right: 5 };
      const idRows: DocTableRow[] = [
        {
          isHeader: true,
          cantSplit: true,
          cells: [
            {
              text: 'DADOS DE IDENTIFICAÇÃO E PLANEJAMENTO SEMANAL',
              bold: true,
              align: 'center',
              colSpan: 4,
              backgroundColorHex: '#F3F4F6',
              textColorHex: '#111827',
              fontSizePt: 10,
              paddingPt: { top: 4.5, bottom: 4.5, left: 6, right: 6 },
            },
          ],
        },
        ...(v.diretoriaText
          ? [
              {
                cantSplit: true,
                cells: [
                  {
                    text: 'URE / DIRETORIA:',
                    bold: true,
                    backgroundColorHex: '#FAFAFA',
                    fontSizePt: 9,
                    paddingPt: labelPad,
                  },
                  {
                    text: v.diretoriaText,
                    colSpan: 3,
                    backgroundColorHex: '#FFFFFF',
                    fontSizePt: 9.5,
                    paddingPt: labelPad,
                  },
                ],
              },
            ]
          : []),
        {
          cantSplit: true,
          cells: [
            {
              text: 'NOME DA ESCOLA:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.escolaText,
              colSpan: 3,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'NOME DO PROFESSOR:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.docenteText,
              colSpan: 3,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'Componente Curricular:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.componente,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
            {
              text: 'Etapa:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.etapaText,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'Ano/Série:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.serie,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
            {
              text: 'Bimestre:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.bimestre,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'Aula:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.aulasText,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
            {
              text: 'Semana:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: `Semana ${v.weekNumber}`,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
          ],
        },
        {
          cantSplit: true,
          cells: [
            {
              text: 'Título da Aula:',
              bold: true,
              backgroundColorHex: '#FAFAFA',
              fontSizePt: 9,
              paddingPt: labelPad,
            },
            {
              text: v.tituloAula,
              italic: true,
              colSpan: 3,
              backgroundColorHex: '#FFFFFF',
              fontSizePt: 9.5,
              paddingPt: labelPad,
            },
          ],
        },
      ];

      blocks.push({
        type: 'table',
        colWidthsPercent: [25, 35, 20, 20],
        borders: { outer: BLACK_1_5PT, inner: BLACK_1PT },
        spaceAfterPt: 6,
        rows: idRows,
      });

      // 6. Tables 2–7
      blocks.push(
        sectionTable(
          'HABILIDADES',
          buildTopicRichParagraphs(v.habilidadesItems, { useTopicMarkers, fontSizePt: 9.5 })
        )
      );
      blocks.push(
        sectionTable(
          'Objeto de Conhecimento',
          buildTopicRichParagraphs(v.objetoConhecimentoItems, { useTopicMarkers, fontSizePt: 9.5 })
        )
      );
      blocks.push(
        sectionTable('Foco Pedagógico', [
          {
            runs: [{ text: v.focoPedagogico, fontSizePt: 9.5, colorHex: '#000000' }],
            align: 'justify',
            spaceAfterPt: 0,
            lineSpacing: 1.25,
          },
        ])
      );
      blocks.push(
        sectionTable(
          'Objetivos da Aula',
          buildTopicRichParagraphs(v.objetivosItems, { useTopicMarkers, fontSizePt: 9.5 })
        )
      );
      blocks.push(
        sectionTable(
          'Aprendizagem Essencial',
          buildTopicRichParagraphs(v.aprendizagemItems, { useTopicMarkers, fontSizePt: 9.5 })
        )
      );
      if (v.weekFarol) {
        const farolParas: DocRichParagraph[] = [];
        v.weekFarol.items.forEach((wf, wfIdx) => {
          const qLabel = wf.questoes === 1 ? '1 questão' : `${wf.questoes} questões`;
          const headerRuns = [
            { text: `${wf.aeCode} (${qLabel})`, bold: true, fontSizePt: 9, colorHex: '#1E3A8A' },
          ];
          if (includeSkillCodes && wf.descritores.length > 0) {
            headerRuns.push({
              text: ` [${wf.descritores.join(', ')}]`,
              bold: false,
              fontSizePt: 8,
              colorHex: '#1D4ED8',
            });
          }
          farolParas.push({
            runs: headerRuns,
            align: 'left',
            spaceBeforePt: wfIdx > 0 ? 4 : 0,
            spaceAfterPt: 2,
          });
          wf.conteudos.forEach((c, cIdx) => {
            const runs = [];
            if (useTopicMarkers) {
              runs.push(
                { text: '• ', bold: true, fontSizePt: 8.5, colorHex: '#1F2937' },
                { text: `${cIdx + 1}. `, bold: true, fontSizePt: 8.5, colorHex: '#1F2937' }
              );
            }
            runs.push(
              { text: `${c.conteudoAvaliado} `, fontSizePt: 8.5, colorHex: '#1F2937' },
              { text: `(Aulas ${c.aulas})`, bold: true, fontSizePt: 8.5, colorHex: '#1E3A8A' }
            );
            farolParas.push({
              runs,
              align: 'justify',
              indentLeftPt: useTopicMarkers ? 8 : 0,
              spaceAfterPt: cIdx < wf.conteudos.length - 1 ? 1.5 : 0,
              lineSpacing: 1.15,
            });
          });
        });

        blocks.push({
          type: 'table',
          colWidthsPercent: [100],
          borders: { outer: BLUE_1PT, inner: BLUE_1PT },
          spaceAfterPt: 6,
          rows: [
            {
              isHeader: true,
              cantSplit: true,
              cells: [
                {
                  text: 'FAROL DA PROVA PAULISTA (CONTEÚDOS AVALIADOS NESTA SEMANA)',
                  bold: true,
                  align: 'left',
                  backgroundColorHex: '#DBEAFE',
                  textColorHex: '#1E3A8A',
                  fontSizePt: 9,
                  paddingPt: { top: 3.5, bottom: 3.5, left: 6, right: 6 },
                },
              ],
            },
            {
              cantSplit: true,
              cells: [
                {
                  text: '',
                  backgroundColorHex: '#EFF6FF',
                  paddingPt: { top: 4.5, bottom: 4.5, left: 6, right: 6 },
                  paragraphs: farolParas,
                },
              ],
            },
          ],
        });
      }
      blocks.push(
        sectionTable(
          'Espaço físico ou ambiente de aprendizagem',
          buildTopicRichParagraphs(v.espacoFisicoItems, { useTopicMarkers, fontSizePt: 9.5 })
        )
      );

      // 7. Table 8: Estratégias de desenvolvimento
      blocks.push(
        sectionTable('Estratégias de desenvolvimento', [
          {
            runs: [{ text: '• ABERTURA:', bold: true, fontSizePt: 8.5, colorHex: '#1B365D' }],
            align: 'left',
            spaceAfterPt: 1.5,
          },
          {
            runs: [{ text: v.estrategias.abertura, fontSizePt: 9.5, colorHex: '#000000' }],
            align: 'justify',
            firstLineIndentPt: 12,
            spaceAfterPt: 5,
            lineSpacing: 1.25,
          },
          {
            runs: [{ text: '• DESENVOLVIMENTO:', bold: true, fontSizePt: 8.5, colorHex: '#1B365D' }],
            align: 'left',
            spaceAfterPt: 1.5,
          },
          {
            runs: [{ text: v.estrategias.desenvolvimento, fontSizePt: 9.5, colorHex: '#000000' }],
            align: 'justify',
            firstLineIndentPt: 12,
            spaceAfterPt: 5,
            lineSpacing: 1.25,
          },
          {
            runs: [{ text: '• ENCERRAMENTO:', bold: true, fontSizePt: 8.5, colorHex: '#1B365D' }],
            align: 'left',
            spaceAfterPt: 1.5,
          },
          {
            runs: [{ text: v.estrategias.encerramento, fontSizePt: 9.5, colorHex: '#000000' }],
            align: 'justify',
            firstLineIndentPt: 12,
            spaceAfterPt: 0,
            lineSpacing: 1.25,
          },
        ])
      );

      // 8. Table 9 & 10: Critérios e Instrumentos de Avaliação
      blocks.push({
        type: 'table',
        colWidthsPercent: [50, 50],
        borders: { outer: BLACK_1PT, inner: BLACK_1PT },
        spaceAfterPt: 6,
        rows: [
          {
            isHeader: true,
            cantSplit: true,
            cells: [
              {
                text: 'CRITÉRIOS DE AVALIAÇÃO',
                bold: true,
                align: 'left',
                backgroundColorHex: '#F9FAFB',
                textColorHex: '#000000',
                fontSizePt: 9,
                paddingPt: { top: 3.5, bottom: 3.5, left: 6, right: 6 },
              },
              {
                text: 'INSTRUMENTOS DE AVALIAÇÃO',
                bold: true,
                align: 'left',
                backgroundColorHex: '#F9FAFB',
                textColorHex: '#000000',
                fontSizePt: 9,
                paddingPt: { top: 3.5, bottom: 3.5, left: 6, right: 6 },
              },
            ],
          },
          {
            cantSplit: true,
            cells: [
              {
                text: '',
                backgroundColorHex: '#FFFFFF',
                paddingPt: { top: 5, bottom: 5, left: 6, right: 6 },
                paragraphs: buildTopicRichParagraphs(v.criteriosItems, {
                  useTopicMarkers,
                  fontSizePt: 9.5,
                }),
              },
              {
                text: '',
                backgroundColorHex: '#FFFFFF',
                paddingPt: { top: 5, bottom: 5, left: 6, right: 6 },
                paragraphs: buildTopicRichParagraphs(v.instrumentosItems, {
                  useTopicMarkers,
                  fontSizePt: 9.5,
                }),
              },
            ],
          },
        ],
      });

      // 9. Table 11: Referências (toggleable)
      if (v.showReferences) {
        blocks.push(
          sectionTable(
            'Referências',
            buildTopicRichParagraphs(v.referenciasItems, { useTopicMarkers, fontSizePt: 9.5 })
          )
        );
      }

      // 10. Signature Block (borderless, line above labels)
      blocks.push({
        type: 'table',
        colWidthsPercent: [45, 10, 45],
        borders: BORDERLESS,
        spaceBeforePt: 14,
        spaceAfterPt: 10,
        rows: [
          {
            cantSplit: true,
            cells: [
              {
                text: '',
                align: 'center',
                paddingPt: { top: 10, bottom: 0, left: 6, right: 6 },
                paragraphs: [
                  {
                    runs: [{ text: ' ', fontSizePt: 8 }],
                    align: 'center',
                    spaceAfterPt: 3,
                    borderBottom: { colorHex: '#000000', sizePt: 1.2 },
                  },
                  {
                    runs: [
                      {
                        text: (data.docente || 'DOCENTE RESPONSÁVEL').toUpperCase(),
                        bold: true,
                        fontSizePt: 9,
                        colorHex: '#1E293B',
                      },
                    ],
                    align: 'center',
                    spaceAfterPt: 1,
                  },
                  {
                    runs: [
                      {
                        text: 'Assinatura do(a) Professor(a)',
                        fontSizePt: 8,
                        colorHex: '#475569',
                      },
                    ],
                    align: 'center',
                    spaceAfterPt: 0,
                  },
                ],
              },
              {
                text: '',
                paddingPt: { top: 0, bottom: 0, left: 0, right: 0 },
              },
              {
                text: '',
                align: 'center',
                paddingPt: { top: 10, bottom: 0, left: 6, right: 6 },
                paragraphs: [
                  {
                    runs: [{ text: ' ', fontSizePt: 8 }],
                    align: 'center',
                    spaceAfterPt: 3,
                    borderBottom: { colorHex: '#000000', sizePt: 1.2 },
                  },
                  {
                    runs: [
                      {
                        text: 'COORDENAÇÃO PEDAGÓGICA / DIREÇÃO',
                        bold: true,
                        fontSizePt: 9,
                        colorHex: '#1E293B',
                      },
                    ],
                    align: 'center',
                    spaceAfterPt: 1,
                  },
                  {
                    runs: [
                      {
                        text: 'Visto e Validação do Plano — CGPG',
                        fontSizePt: 8,
                        colorHex: '#475569',
                      },
                    ],
                    align: 'center',
                    spaceAfterPt: 0,
                  },
                ],
              },
            ],
          },
        ],
      });

      // 11. Dashed-top EFAPE footer strip
      blocks.push({
        type: 'table',
        colWidthsPercent: [50, 50],
        borders: {
          outer: NO_BORDER,
          inner: NO_BORDER,
          top: { style: 'dashed', colorHex: '#CCCCCC', sizePt: 0.75 },
        },
        rows: [
          {
            cantSplit: true,
            cells: [
              {
                text: 'https://avaefape.educacao.sp.gov.br/',
                align: 'left',
                textColorHex: '#777777',
                fontSizePt: 7.5,
                paddingPt: { top: 4, bottom: 0, left: 0, right: 4 },
              },
              {
                text: `Semana ${v.weekNumber} • Documento Curricular Escolar Integrado (SEDUC-SP)`,
                align: 'right',
                textColorHex: '#777777',
                fontSizePt: 7.5,
                paddingPt: { top: 4, bottom: 0, left: 4, right: 0 },
              },
            ],
          },
        ],
      });
    });

    return blocks;
  }
}
