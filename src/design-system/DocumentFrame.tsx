import React, { useState } from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Printer,
  Sliders,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { sanitizePreviewHtml } from '../lib/sanitizePreviewHtml';

export interface DocumentFrameProps {
  htmlContent: string;
  marginSettings: { top: number; right: number; bottom: number; left: number };
  planFormat: string;
  onOpenMargins: () => void;
  onCopy: () => void;
  onDownloadDoc: () => void;
  onDownloadHtml: () => void;
  onPrintPdf: () => void;
  onWeekTriggerClick?: (weekIdx: number) => void;
  onSaveGoogleDocs?: () => void;
}

export const DocumentFrame: React.FC<DocumentFrameProps> = ({
  htmlContent,
  marginSettings,
  planFormat,
  onOpenMargins,
  onCopy,
  onDownloadDoc,
  onDownloadHtml,
  onPrintPdf,
  onWeekTriggerClick,
  onSaveGoogleDocs,
}) => {
  const [zoomLevel, setZoomLevel] = useState(100);

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(140, prev + 10));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(70, prev - 10));
  const handleResetZoom = () => setZoomLevel(100);

  return (
    <div className="ui-panel overflow-hidden flex flex-col flex-1 h-full">
      {/* Barra de ações */}
      <div className="bg-[var(--bg-card)] border-b border-[var(--border-subtle)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-semibold text-[var(--ink-primary)] whitespace-nowrap">
            Pré-visualização A4
          </span>

          <div className="hidden sm:inline-flex items-center gap-0.5 bg-[var(--bg-elevated)] p-0.5 rounded-md border border-[var(--border-subtle)] text-xs">
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded hover:bg-[var(--bg-inset)] transition cursor-pointer"
              title="Diminuir zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded transition tabular-nums cursor-pointer"
              title="Redefinir zoom (100%)"
            >
              {zoomLevel}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded hover:bg-[var(--bg-inset)] transition cursor-pointer"
              title="Aumentar zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Botões de exportação */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMargins}
            className="ui-btn ui-btn-secondary"
            title="Configurar margens A4 (cm)"
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
            <span className="tabular-nums">
              {marginSettings.top} &times; {marginSettings.left} cm
            </span>
          </button>

          <button
            type="button"
            onClick={onCopy}
            className="ui-btn ui-btn-secondary"
          >
            <Copy className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
            <span>Copiar</span>
          </button>

          <button
            type="button"
            onClick={onDownloadHtml}
            className="ui-btn ui-btn-secondary"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
            <span>HTML</span>
          </button>

          <button
            type="button"
            onClick={onPrintPdf}
            className="ui-btn ui-btn-secondary"
          >
            <Printer className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
            <span>Imprimir / PDF</span>
          </button>

          {onSaveGoogleDocs && (
            <button
              type="button"
              onClick={onSaveGoogleDocs}
              className="ui-btn ui-btn-secondary"
              title="Salvar direto no Google Docs com formatação"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
              <span>Google Docs</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDownloadDoc}
            className="ui-btn ui-btn-primary"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar DOCX</span>
          </button>
        </div>
      </div>

      {/* Folha A4 */}
      <div className="flex-1 overflow-auto atelier-scroll p-4 sm:p-6 md:p-8 flex justify-center atelier-drafting-mat">
        <div
          style={{
            transform: `scale(${zoomLevel / 100})`,
            transformOrigin: 'top center',
            transition: 'transform 0.15s ease-out',
          }}
          className="w-full max-w-[29.7cm] flex justify-center"
        >
          <div
            className="paper-scope bg-white atelier-paper-sheet rounded-[3px] w-full max-w-[29.7cm] box-border text-left"
            style={{
              paddingTop: `${marginSettings.top}cm`,
              paddingBottom: `${marginSettings.bottom}cm`,
              paddingLeft: `${marginSettings.left}cm`,
              paddingRight: `${marginSettings.right}cm`,
              fontFamily: "Cambria, 'Cambria Math', Georgia, serif",
            }}
          >
            <style>{`
              ${planFormat === 'ava-efape' ? `
                #output-document { font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; color: black; line-height: 1.35; }
                #output-document p, #output-document td, #output-document li, #output-document span { font-size: 11pt !important; font-weight: normal; margin-top: 0; margin-bottom: 6pt; text-align: justify; line-height: 1.35; }
                #output-document strong, #output-document b, #output-document th, #output-document h1, #output-document h2, #output-document h3 { font-size: 12pt !important; font-weight: bold; }
                #output-document ul { margin-top: 0; margin-bottom: 0; padding-left: 15pt; }
                #output-document li { margin-bottom: 3pt; text-align: justify; line-height: 1.35; }
                #output-document table { border-collapse: collapse; width: 100%; margin-bottom: 12pt; font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; line-height: 1.35; }
                #output-document td { padding: 6pt; vertical-align: top; word-wrap: break-word; text-align: justify; font-family: Cambria, 'Cambria Math', Georgia, serif; }
                #output-document .weekly-plan-page { border: none !important; box-shadow: none !important; margin-bottom: 0 !important; padding: 0 !important; background: transparent !important; }
              ` : `
                #output-document { font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; line-height: 1.2; color: black; }
                #output-document p, #output-document td, #output-document li, #output-document span { font-size: 11pt !important; font-weight: normal; margin-top: 0; margin-bottom: 6pt; text-align: justify; line-height: 1.2; }
                #output-document strong, #output-document b, #output-document th, #output-document h1, #output-document h2, #output-document h3 { font-size: 12pt !important; font-weight: bold; }
                #output-document ul { margin-top: 0; margin-bottom: 0; padding-left: 15pt; }
                #output-document li { margin-bottom: 3pt; text-align: justify; line-height: 1.2; }
                #output-document table { table-layout: fixed; border-collapse: collapse; width: 100%; margin-bottom: 12pt; font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; line-height: 1.2; }
                #output-document td { border: 1pt solid black; padding: 5pt; word-wrap: break-word; text-align: justify; font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; line-height: 1.2; }
              `}
            `}</style>
            <div
              id="output-document"
              dangerouslySetInnerHTML={{ __html: sanitizePreviewHtml(htmlContent) }}
              onClick={(e) => {
                const target = e.target as HTMLElement;
                const trigger = target.closest('.gemini-prompt-trigger');
                if (trigger && onWeekTriggerClick) {
                  e.preventDefault();
                  const weekIdxAttr = trigger.getAttribute('data-week-idx');
                  if (weekIdxAttr !== null) {
                    onWeekTriggerClick(parseInt(weekIdxAttr, 10));
                  }
                }
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
