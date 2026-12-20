import { z } from 'zod';

export const searchCurriculumQuerySchema = z.object({
  q: z.string().trim().max(200).optional().default(''),
  subject: z.string().trim().max(120).optional().default(''),
  grade: z.string().trim().max(80).optional().default(''),
  bimester: z.string().trim().max(80).optional().default(''),
});

export type SearchCurriculumQuery = z.infer<typeof searchCurriculumQuerySchema>;
