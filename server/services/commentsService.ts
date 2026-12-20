import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { containsPromptInjection, sanitizeInput } from '../../src/lib/securityPrompt';
import { CreateCommentInput } from '../schemas/commentsSchema';

export interface CommentRecord {
  id: string;
  name: string;
  role: string;
  rating: number;
  text: string;
  date: string;
  timestamp: number;
  likes: number;
}

export class CommentValidationError extends Error {
  status = 400;
}

export class CommentNotFoundError extends Error {
  status = 404;
}

export interface CommentsService {
  listComments: () => Promise<CommentRecord[]>;
  addComment: (input: CreateCommentInput) => Promise<{ comment: CommentRecord; comments: CommentRecord[] }>;
  likeComment: (id: string) => Promise<CommentRecord[]>;
}

export function createCommentsService(
  filePath: string,
  maxComments = 500
): CommentsService {
  let writeQueue: Promise<unknown> = Promise.resolve();

  async function ensureCommentsFile(): Promise<void> {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
    try {
      await fs.access(filePath);
    } catch {
      await fs.writeFile(filePath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  async function readCommentsFromDisk(): Promise<CommentRecord[]> {
    await ensureCommentsFile();
    const raw = await fs.readFile(filePath, 'utf-8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  }

  async function writeCommentsToDisk(comments: CommentRecord[]): Promise<void> {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
    const bounded = comments.slice(0, maxComments);
    const tempFile = `${filePath}.${crypto.randomUUID()}.tmp`;
    try {
      await fs.writeFile(tempFile, JSON.stringify(bounded, null, 2), 'utf-8');
      await fs.rename(tempFile, filePath);
    } catch (err) {
      await fs.unlink(tempFile).catch(() => undefined);
      throw err;
    }
  }

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = writeQueue.then(task, task);
    writeQueue = next.catch(() => undefined);
    return next;
  }

  return {
    async listComments(): Promise<CommentRecord[]> {
      return readCommentsFromDisk();
    },

    async addComment(input: CreateCommentInput) {
      if (
        containsPromptInjection(input.text) ||
        containsPromptInjection(input.name) ||
        containsPromptInjection(input.role || '')
      ) {
        throw new CommentValidationError(
          'Conteúdo do comentário possui padrões de texto inválidos ou não permitidos.'
        );
      }

      const cleanName = sanitizeInput(input.name).slice(0, 80);
      const cleanRole = sanitizeInput(input.role || 'Docente da Rede Estadual').slice(0, 100) || 'Docente da Rede Estadual';
      const cleanText = sanitizeInput(input.text).slice(0, 1000);

      if (!cleanName || !cleanText) {
        throw new CommentValidationError('Nome e comentário são obrigatórios após sanitização.');
      }

      const newComment: CommentRecord = {
        id: crypto.randomUUID(),
        name: cleanName,
        role: cleanRole,
        rating: Math.min(5, Math.max(1, input.rating ?? 5)),
        text: cleanText,
        date: new Date().toLocaleDateString('pt-BR'),
        timestamp: Date.now(),
        likes: 0,
      };

      return enqueue(async () => {
        const comments = await readCommentsFromDisk();
        const nextComments = [newComment, ...comments].slice(0, maxComments);
        await writeCommentsToDisk(nextComments);
        return { comment: newComment, comments: nextComments };
      });
    },

    async likeComment(id: string): Promise<CommentRecord[]> {
      return enqueue(async () => {
        const comments = await readCommentsFromDisk();
        let found = false;

        const updatedComments = comments.map((item) => {
          if (item.id === id) {
            found = true;
            return { ...item, likes: (item.likes || 0) + 1 };
          }
          return item;
        });

        if (!found) {
          throw new CommentNotFoundError('Comentário não encontrado.');
        }

        await writeCommentsToDisk(updatedComments);
        return updatedComments;
      });
    },
  };
}
