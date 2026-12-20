import { z } from 'zod';

export const verifyPromptSchema = z.object({
  prompt: z
    .string({ error: 'Prompt é obrigatório.' })
    .trim()
    .min(1, 'Prompt é obrigatório.')
    .max(10000, 'Prompt excede o limite de 10.000 caracteres.'),
});

export type VerifyPromptInput = z.infer<typeof verifyPromptSchema>;
