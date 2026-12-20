import { z } from 'zod';

export const createCommentSchema = z.object({
  name: z
    .string({ error: 'O nome é obrigatório.' })
    .trim()
    .min(1, 'O nome é obrigatório.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
  role: z
    .string()
    .trim()
    .max(100, 'O cargo deve ter no máximo 100 caracteres.')
    .optional()
    .default('Docente da Rede Estadual'),
  rating: z.coerce
    .number()
    .int()
    .min(1, 'Avaliação mínima é 1.')
    .max(5, 'Avaliação máxima é 5.')
    .optional()
    .default(5),
  text: z
    .string({ error: 'O comentário/avaliação é obrigatório.' })
    .trim()
    .min(1, 'O comentário/avaliação é obrigatório.')
    .max(1000, 'O comentário deve ter no máximo 1000 caracteres.'),
});

export const commentIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{4,80}$/, 'ID de comentário inválido.'),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type CommentIdParam = z.infer<typeof commentIdParamSchema>;
