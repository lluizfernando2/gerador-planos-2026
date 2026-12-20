import { z } from 'zod';

export const validatePlanSchema = z.object({
  escola: z.string().trim().max(200).optional().default('Escola Estadual'),
  docente: z.string().trim().max(200).optional().default('Docente Responsável'),
  componente: z
    .string({ error: 'Parâmetros obrigatórios ausentes: componente, serie ou bimestre.' })
    .trim()
    .min(1, 'Parâmetros obrigatórios ausentes: componente, serie ou bimestre.')
    .max(120),
  serie: z
    .string({ error: 'Parâmetros obrigatórios ausentes: componente, serie ou bimestre.' })
    .trim()
    .min(1, 'Parâmetros obrigatórios ausentes: componente, serie ou bimestre.')
    .max(80),
  bimestre: z
    .string({ error: 'Parâmetros obrigatórios ausentes: componente, serie ou bimestre.' })
    .trim()
    .min(1, 'Parâmetros obrigatórios ausentes: componente, serie ou bimestre.')
    .max(80),
  selectedLessons: z.array(z.unknown()).max(500).optional().default([]),
});

export type ValidatePlanInput = z.infer<typeof validatePlanSchema>;
