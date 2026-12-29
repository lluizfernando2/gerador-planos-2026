import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Loader2,
  MoreHorizontal,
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
  isExportingPdf?: boolean;
  onOpenMargins: () => void;
  onCopy: () => void;
  onDownloadDoc: () => void;
  onDownloadPdf?: () => void;
  onDownloadHtml: () => void;
  onPrintPdf: () => void;
  onWeekTriggerClick?: (weekIdx: number) => void;
  onSaveGoogleDocs?: () => void;
}

export const DocumentFrame: React.FC<DocumentFrameProps> = ({
  htmlContent,
  marginSettings,
  planFormat,
  isExportingPdf = false,
  onOpenMargins,
  onCopy,
  onDownloadDoc,
  onDownloadPdf,
  onDownloadHtml,
  onPrintPdf,
  onWeekTriggerClick,
  onSaveGoogleDocs,
}) => {
  const [zoomLevel, setZoomLevel] = useState(100);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(140, prev + 10));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(70, prev - 10));
  const handleResetZoom = () => setZoomLevel(100);

  useEffect(() => {
    if (!showMoreMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showMoreMenu]);

  return (
    <div className="ui-panel overflow-hidden flex flex-col flex-1">
      {/* Barra de ações limpa e colorida por função (sem parede de botões) */}
      <div className="bg-[var(--bg-card)] border-b border-[var(--border-subtle)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <h2 className="text-[20px] font-semibold text-[var(--ink-primary)] whitespace-nowrap">
            Folha A4 pronta
          </h2>

          <div className="hidden xl:inline-flex items-center gap-0.5 bg-[var(--bg-inset)] p-1 rounded-lg border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-2 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded-md hover:bg-[var(--bg-card)] transition-colors cursor-pointer"
              title="Diminuir zoom"
              aria-label="Diminuir zoom"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="px-2 py-1 text-[14px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-card)] rounded-md transition-colors tabular-nums cursor-pointer"
              title="Redefinir zoom para 100%"
            >
              {zoomLevel}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-2 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded-md hover:bg-[var(--bg-card)] transition-colors cursor-pointer"
              title="Aumentar zoom"
              aria-label="Aumentar zoom"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Ações principais coloridas: Word (Azul), PDF (Carmim), Imprimir e Mais opções */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadDoc}
            className="ui-btn ui-btn-primary"
          >
            <Download className="w-5 h-5 shrink-0" />
            <span>Baixar Word</span>
          </button>

          {onDownloadPdf && (
            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isExportingPdf}
              className="ui-btn ui-btn-pdf"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                  <span>Gerando PDF…</span>
                </>
              ) : (
                <>
                  <FileText className="w-5 h-5 shrink-0" />
                  <span>Baixar PDF</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onPrintPdf}
            className="ui-btn ui-btn-secondary"
          >
            <Printer className="w-5 h-5 shrink-0" />
            <span>Imprimir</span>
          </button>

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              aria-expanded={showMoreMenu}
              className="ui-btn ui-btn-secondary"
            >
              <MoreHorizontal className="w-5 h-5 shrink-0" />
              <span>Mais</span>
              <ChevronDown className="w-4 h-4 shrink-0" />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl z-30 py-2 text-[16px]">
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenMargins();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Sliders className="w-5 h-5 text-[var(--accent)] shrink-0" />
                    <span>Margens A4</span>
                  </span>
                  <span className="text-[14px] text-[var(--ink-muted)] tabular-nums">
                    {marginSettings.top} × {marginSettings.left} cm
                  </span>
                </button>

                {onSaveGoogleDocs && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onSaveGoogleDocs();
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-3 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-5 h-5 text-[var(--accent)] shrink-0" />
                    <span>Salvar no Google Docs</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onCopy();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
                >
                  <Copy className="w-5 h-5 text-[var(--ink-secondary)] shrink-0" />
                  <span>Copiar tabelas</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onDownloadHtml();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
                >
                  <FileCode2 className="w-5 h-5 text-[var(--ink-secondary)] shrink-0" />
                  <span>Baixar arquivo HTML</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Aviso discreto no mobile indicando rolagem horizontal da folha A4 sem esmagar colunas */}
      <div className="md:hidden px-4 py-2 bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] text-[14px] text-[var(--ink-secondary)]">
        Deslize a folha para os lados para ler todas as colunas em tamanho normal.
      </div>

      {/* Folha A4 (com largura mínima de 680px para nunca esmagar tabelas no celular) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto atelier-scroll p-4 sm:p-6 md:p-8 atelier-drafting-mat">
        <div
          style={{
            transform: `scale(${zoomLevel / 100})`,
            transformOrigin: 'top left',
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="min-w-[680px] max-w-[29.7cm] mx-auto"
        >
          <div
            className="paper-scope bg-white atelier-paper-sheet rounded-[4px] w-full box-border text-left"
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
