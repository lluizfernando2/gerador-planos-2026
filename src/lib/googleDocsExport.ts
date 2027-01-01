import { sanitizePreviewHtml } from './sanitizePreviewHtml';

/**
 * Google Docs Export Service
 * Uploads sanitized gold-standard HTML to Google Drive converting it natively into
 * a formatted Google Doc (preserving tables, colors, borders, typography, and logo).
 * Falls back to the Google Docs API plain-text insertion if multipart upload fails.
 */
export async function saveToGoogleDocs(
  title: string,
  htmlContent: string,
  accessToken: string
): Promise<string> {
  if (!accessToken) {
    throw new Error(
      'Token OAuth do Google ausente. Por favor, conecte-se com sua conta Google para salvar no Google Docs.'
    );
  }

  const safeTitle = title || 'Plano de Ensino 2026 - SEDUC-SP';
  const sanitizedHtml = sanitizePreviewHtml(htmlContent || '');
  const fullHtml = sanitizedHtml.trim().toLowerCase().startsWith('<!doctype') ||
    sanitizedHtml.trim().toLowerCase().startsWith('<html')
    ? sanitizedHtml
    : `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${safeTitle}</title></head><body>${sanitizedHtml}</body></html>`;

  // 1. Preferred: Drive v3 multipart HTML -> Google Doc conversion (clones tables, colors, borders, and logo)
  try {
    const boundary = `-------seduc_doc_${Date.now()}`;
    const metadataPart = JSON.stringify({
      name: safeTitle,
      mimeType: 'application/vnd.google-apps.document',
    });
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadataPart,
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      '',
      fullHtml,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    const driveRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );

    if (driveRes.ok) {
      const driveData = await driveRes.json();
      if (driveData?.id) {
        return `https://docs.google.com/document/d/${driveData.id}/edit`;
      }
    }
  } catch (err) {
    console.warn('[saveToGoogleDocs] Drive HTML conversion fallback triggered:', err);
  }

  // 2. Fallback: Docs API plain creation
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: safeTitle }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Erro ao criar documento no Google Docs: ${errText}`);
  }

  const docData = await createRes.json();
  const documentId = docData.documentId;

  const parsedDoc = new DOMParser().parseFromString(sanitizedHtml, 'text/html');
  const textContent = parsedDoc.body?.textContent || '';

  const updateRes = await fetch(
    `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              text: textContent,
              location: {
                index: 1,
              },
            },
          },
        ],
      }),
    }
  );

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    throw new Error(`Erro ao popular documento no Google Docs: ${errText}`);
  }

  return `https://docs.google.com/document/d/${documentId}/edit`;
}
