import { Request, Response, NextFunction } from 'express';

export function apiNotFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: 'Rota da API não encontrada.',
  });
}

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const status =
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;

  if (err instanceof SyntaxError && status === 400 && 'body' in err) {
    res.status(400).json({
      success: false,
      error: 'JSON inválido no corpo da requisição.',
    });
    return;
  }

  if (status === 403) {
    res.status(403).json({
      success: false,
      error: 'Requisição bloqueada pela política de segurança.',
    });
    return;
  }

  if (status === 413) {
    res.status(413).json({
      success: false,
      error: 'Tamanho do corpo da requisição excede o limite permitido.',
    });
    return;
  }

  console.error('Server error:', err instanceof Error ? err.message : 'Unknown error');
  res.status(status >= 400 && status < 600 ? status : 500).json({
    success: false,
    error: 'Erro interno no servidor.',
  });
}
