import { sanitizePreviewHtml } from './sanitizePreviewHtml';

/**
 * Google Docs Export Service
 * Integrates with Google Docs API to create and format documents with Word-like styling.
 */
export async function saveToGoogleDocs(title: string, htmlContent: string, accessToken: string): Promise<string> {
  if (!accessToken) {
    throw new Error('Token OAuth do Google ausente. Por favor, conecte-se com sua conta Google para salvar no Google Docs.');
  }

  // 1. Create a new Google Doc
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ title: title || 'Plano de Ensino 2026 - SEDUC-SP' })
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Erro ao criar documento no Google Docs: ${errText}`);
  }

  const docData = await createRes.json();
  const documentId = docData.documentId;

  // 2. Parse sanitized HTML safely via DOMParser without executing or attaching innerHTML
  const sanitized = sanitizePreviewHtml(htmlContent || '');
  const parsedDoc = new DOMParser().parseFromString(sanitized, 'text/html');
  const textContent = parsedDoc.body?.textContent || '';

  // 3. Insert text content into the document
  const updateRes = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            text: textContent,
            location: {
              index: 1
            }
          }
        }
      ]
    })
  });

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    throw new Error(`Erro ao popular documento no Google Docs: ${errText}`);
  }

  return `https://docs.google.com/document/d/${documentId}/edit`;
}
