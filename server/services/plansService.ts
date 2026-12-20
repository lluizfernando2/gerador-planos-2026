import { sanitizeInput } from '../../src/lib/securityPrompt';
import { ValidatePlanInput } from '../schemas/plansSchema';

export function validateLessonPlanInput(input: ValidatePlanInput) {
  return {
    valid: true,
    message: 'Parâmetros do plano de ensino validados com sucesso.',
    payloadSummary: {
      escola: sanitizeInput(input.escola || 'Escola Estadual') || 'Escola Estadual',
      docente: sanitizeInput(input.docente || 'Docente Responsável') || 'Docente Responsável',
      componente: sanitizeInput(input.componente),
      serie: sanitizeInput(input.serie),
      bimestre: sanitizeInput(input.bimestre),
      totalAulasSelecionadas: input.selectedLessons.length,
    },
  };
}
