import {
  Document as DocxDocument,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  TableBorders,
  WidthType,
  TableLayoutType,
  AlignmentType,
  BorderStyle,
  ShadingType,
  VerticalAlign,
  HeightRule,
  Header,
  Footer,
  PageNumber,
  PageBreak,
  ITableCellBorders,
  IBorderOptions,
} from 'docx';
import {
  DocumentModel,
  DocBlock,
  DocBorderSpec,
  DocRichParagraph,
  DocTableBlock,
  DocTextRun,
} from '../model/DocumentModel';
import { mmToTwips, ptToHalfPt, ptToTwips, calculateUsableWidthTwips } from '../utils/docxUnits';

function decodeBase64DataUri(dataUri: string): Uint8Array | null {
  const idx = dataUri.indexOf(',');
  const b64 = (idx >= 0 ? dataUri.slice(idx + 1) : dataUri).trim();
  if (!b64) return null;
  try {
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    }
  } catch {
    return null;
  }
  return null;
}

function getPngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  // PNG signature: 89 50 4E 47
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width > 0 && height > 0) {
    return { width, height };
  }
  return null;
}

function toHex(color?: string, fallback = '000000'): string {
  if (!color) return fallback;
  return color.replace('#', '').toUpperCase();
}

function toDocxBorder(spec?: DocBorderSpec): IBorderOptions {
  if (!spec || spec.style === 'none') {
    return { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  }
  return {
    style: spec.style === 'dashed' ? BorderStyle.DASHED : BorderStyle.SINGLE,
    size: Math.max(1, Math.round((spec.sizePt ?? 0.75) * 8)),
    color: toHex(spec.colorHex, '000000'),
  };
}

export class NativeDocxRenderer {
  /**
   * Renders a DocumentModel into a native docx.Document object
   */
  public renderToDocument(model: DocumentModel): DocxDocument {
    const usableWidthTwips = calculateUsableWidthTwips(
      model.page.widthMm,
      model.page.marginsMm.left,
      model.page.marginsMm.right
    );

    const childrenElements = model.blocks.flatMap((block) =>
      this.renderBlock(block, model, usableWidthTwips)
    );

    const headers = model.header.hideRunningHeader
      ? undefined
      : { default: this.buildHeader(model) };

    const footers = model.footer.hideRunningFooter
      ? undefined
      : { default: this.buildFooter(model) };

    return new DocxDocument({
      styles: {
        default: {
          document: {
            run: {
              font: model.styles.fontFamily,
              size: ptToHalfPt(model.styles.baseFontSizePt),
            },
          },
        },
      },
      sections: [
        {
          properties: {
            page: {
              size: {
                width: mmToTwips(model.page.widthMm),
                height: mmToTwips(model.page.heightMm),
              },
              margin: {
                top: mmToTwips(model.page.marginsMm.top),
                bottom: mmToTwips(model.page.marginsMm.bottom),
                left: mmToTwips(model.page.marginsMm.left),
                right: mmToTwips(model.page.marginsMm.right),
              },
            },
          },
          headers,
          footers,
          children: childrenElements,
        },
      ],
    });
  }

  public async renderToBlob(model: DocumentModel): Promise<Blob> {
    const doc = this.renderToDocument(model);
    return await Packer.toBlob(doc);
  }

  public async renderToBuffer(model: DocumentModel): Promise<Buffer> {
    const doc = this.renderToDocument(model);
    return await Packer.toBuffer(doc);
  }

  private renderBlock(
    block: DocBlock,
    model: DocumentModel,
    usableWidthTwips: number
  ): Array<Paragraph | Table> {
    switch (block.type) {
      case 'paragraph': {
        const align = this.getAlignment(block.align);
        const runs = block.runs && block.runs.length > 0
          ? block.runs.map((r) => this.buildTextRun(r, model))
          : block.text.split('\n').flatMap((line, idx, array) => {
              const run = new TextRun({
                text: line,
                bold: block.bold,
                italics: block.italic,
                font: model.styles.fontFamily,
                size: ptToHalfPt(block.fontSizePt || model.styles.baseFontSizePt),
                color: block.colorHex ? toHex(block.colorHex) : undefined,
              });
              return idx < array.length - 1 ? [run, new TextRun({ break: 1 })] : [run];
            });

        return [
          new Paragraph({
            alignment: align,
            shading: block.backgroundColorHex
              ? { type: ShadingType.CLEAR, fill: toHex(block.backgroundColorHex) }
              : undefined,
            spacing: {
              before: block.spaceBeforePt !== undefined ? ptToTwips(block.spaceBeforePt) : 0,
              after: block.spaceAfterPt !== undefined ? ptToTwips(block.spaceAfterPt) : 0,
            },
            children: runs,
          }),
        ];
      }

      case 'heading': {
        const align = this.getAlignment(block.align);
        const fontSize = block.level === 1 ? 16 : block.level === 2 ? 14 : 12;
        return [
          new Paragraph({
            alignment: align,
            spacing: {
              before: block.spaceBeforePt !== undefined ? ptToTwips(block.spaceBeforePt) : 240,
              after: block.spaceAfterPt !== undefined ? ptToTwips(block.spaceAfterPt) : 120,
            },
            children: [
              new TextRun({
                text: block.text,
                bold: true,
                font: model.styles.fontFamily,
                size: ptToHalfPt(fontSize),
                color: block.colorHex ? toHex(block.colorHex) : undefined,
              }),
            ],
          }),
        ];
      }

      case 'divider': {
        return [
          new Paragraph({
            spacing: {
              before: block.spaceBeforePt !== undefined ? ptToTwips(block.spaceBeforePt) : 0,
              after: block.spaceAfterPt !== undefined ? ptToTwips(block.spaceAfterPt) : ptToTwips(8),
              line: ptToTwips(2),
            },
            border: {
              bottom: {
                style: block.style === 'dashed' ? BorderStyle.DASHED : BorderStyle.SINGLE,
                size: Math.max(4, Math.round(block.sizePt * 8)),
                color: toHex(block.colorHex, 'A31515'),
                space: 1,
              },
            },
            children: [],
          }),
        ];
      }

      case 'table': {
        const elements: Array<Paragraph | Table> = [];
        if (block.spaceBeforePt && block.spaceBeforePt > 0) {
          elements.push(
            new Paragraph({
              spacing: { before: 0, after: ptToTwips(block.spaceBeforePt), line: ptToTwips(1) },
              children: [],
            })
          );
        }
        elements.push(this.renderTable(block, model, usableWidthTwips));
        if (block.spaceAfterPt && block.spaceAfterPt > 0) {
          elements.push(
            new Paragraph({
              spacing: { before: 0, after: ptToTwips(block.spaceAfterPt), line: ptToTwips(1) },
              children: [],
            })
          );
        }
        return elements;
      }

      case 'pageBreak': {
        return [
          new Paragraph({
            spacing: { before: 0, after: 0 },
            children: [new PageBreak()],
          }),
        ];
      }
    }
  }

  private buildTextRun(r: DocTextRun, model: DocumentModel, fallbackSizePt?: number): TextRun {
    return new TextRun({
      text: r.text,
      bold: r.bold,
      italics: r.italic,
      font: model.styles.fontFamily,
      size: ptToHalfPt(r.fontSizePt || fallbackSizePt || model.styles.baseFontSizePt),
      color: r.colorHex ? toHex(r.colorHex) : '000000',
      shading: r.shadingHex
        ? { type: ShadingType.CLEAR, fill: toHex(r.shadingHex) }
        : undefined,
      border: r.borderHex
        ? {
            style: BorderStyle.SINGLE,
            size: 4,
            color: toHex(r.borderHex),
            space: 1,
          }
        : undefined,
    });
  }

  private renderRichParagraph(p: DocRichParagraph, model: DocumentModel, fallbackSizePt?: number): Paragraph {
    const lineVal = p.lineSpacing ? Math.round(p.lineSpacing * 240) : undefined;
    return new Paragraph({
      alignment: this.getAlignment(p.align),
      indent:
        p.indentLeftPt || p.firstLineIndentPt
          ? {
              left: p.indentLeftPt ? ptToTwips(p.indentLeftPt) : undefined,
              firstLine: p.firstLineIndentPt ? ptToTwips(p.firstLineIndentPt) : undefined,
            }
          : undefined,
      spacing: {
        before: p.spaceBeforePt !== undefined ? ptToTwips(p.spaceBeforePt) : 0,
        after: p.spaceAfterPt !== undefined ? ptToTwips(p.spaceAfterPt) : 40,
        line: lineVal,
      },
      shading: p.shadingHex
        ? { type: ShadingType.CLEAR, fill: toHex(p.shadingHex) }
        : undefined,
      border:
        p.borderLeft || p.borderBottom
          ? {
              left: p.borderLeft
                ? {
                    style: BorderStyle.SINGLE,
                    size: Math.max(4, Math.round(p.borderLeft.sizePt * 8)),
                    color: toHex(p.borderLeft.colorHex),
                    space: 4,
                  }
                : undefined,
              bottom: p.borderBottom
                ? {
                    style: BorderStyle.SINGLE,
                    size: Math.max(4, Math.round(p.borderBottom.sizePt * 8)),
                    color: toHex(p.borderBottom.colorHex),
                    space: 2,
                  }
                : undefined,
            }
          : undefined,
      children: p.runs.map((r) => this.buildTextRun(r, model, fallbackSizePt)),
    });
  }

  private renderTable(block: DocTableBlock, model: DocumentModel, totalWidthTwips: number): Table {
    const colTwips = block.colWidthsPercent.map((pct) =>
      Math.round((pct / 100) * totalWidthTwips)
    );

    const outerSpec = block.borders?.outer;
    const innerSpec = block.borders?.inner;
    const hasExplicitTableBorders = Boolean(
      block.borders &&
        (outerSpec ||
          innerSpec ||
          block.borders.top ||
          block.borders.bottom ||
          block.borders.left ||
          block.borders.right)
    );

    const tableBorders = hasExplicitTableBorders
      ? {
          top: toDocxBorder(block.borders?.top ?? outerSpec),
          bottom: toDocxBorder(block.borders?.bottom ?? outerSpec),
          left: toDocxBorder(block.borders?.left ?? outerSpec),
          right: toDocxBorder(block.borders?.right ?? outerSpec),
          insideHorizontal: toDocxBorder(innerSpec ?? outerSpec),
          insideVertical: toDocxBorder(innerSpec ?? outerSpec),
        }
      : TableBorders.NONE;

    const rows = block.rows.map((row) => {
      let colOffset = 0;
      const cells = row.cells.map((cell) => {
        const span = cell.colSpan || 1;
        let cellWidthTwips = 0;
        for (let i = 0; i < span; i++) {
          cellWidthTwips += colTwips[colOffset + i] || colTwips[colTwips.length - 1];
        }
        colOffset += span;

        const children: Paragraph[] = [];

        if (cell.image) {
          const imgBytes = decodeBase64DataUri(cell.image.base64DataUri);
          if (imgBytes) {
            const dims = getPngDimensions(imgBytes);
            const widthPx = Math.round(cell.image.widthPt * (96 / 72));
            const heightPx = cell.image.heightPt
              ? Math.round(cell.image.heightPt * (96 / 72))
              : dims
              ? Math.max(12, Math.round((widthPx * dims.height) / dims.width))
              : Math.round(widthPx * 0.38);
            children.push(
              new Paragraph({
                alignment: this.getAlignment(cell.image.align || 'left'),
                spacing: { before: 0, after: 0 },
                children: [
                  new ImageRun({
                    type: 'png',
                    data: imgBytes,
                    transformation: { width: widthPx, height: heightPx },
                  }),
                ],
              })
            );
          }
        }

        if (cell.paragraphs && cell.paragraphs.length > 0) {
          for (const rp of cell.paragraphs) {
            children.push(this.renderRichParagraph(rp, model, cell.fontSizePt));
          }
        } else if (cell.text !== '' || children.length === 0) {
          const align = this.getAlignment(cell.align);
          const lines = cell.text.split('\n');
          for (const line of lines) {
            children.push(
              new Paragraph({
                alignment: align,
                spacing:
                  row.heightPt !== undefined && row.heightPt <= 6
                    ? { before: 0, after: 0, line: ptToTwips(1) }
                    : { before: 20, after: 20 },
                children: [
                  new TextRun({
                    text: line,
                    bold: cell.bold,
                    italics: cell.italic,
                    font: model.styles.fontFamily,
                    size: ptToHalfPt(cell.fontSizePt || model.styles.baseFontSizePt),
                    color: cell.textColorHex ? toHex(cell.textColorHex) : '000000',
                  }),
                ],
              })
            );
          }
        }

        let cellBorders: ITableCellBorders | undefined;
        if (cell.borders) {
          cellBorders = {
            top: cell.borders.top ? toDocxBorder(cell.borders.top) : undefined,
            bottom: cell.borders.bottom ? toDocxBorder(cell.borders.bottom) : undefined,
            left: cell.borders.left ? toDocxBorder(cell.borders.left) : undefined,
            right: cell.borders.right ? toDocxBorder(cell.borders.right) : undefined,
          };
        }

        const margins = cell.paddingPt
          ? {
              top: ptToTwips(cell.paddingPt.top),
              bottom: ptToTwips(cell.paddingPt.bottom),
              left: ptToTwips(cell.paddingPt.left),
              right: ptToTwips(cell.paddingPt.right),
            }
          : cell.paddingMm
          ? {
              top: mmToTwips(cell.paddingMm.top),
              bottom: mmToTwips(cell.paddingMm.bottom),
              left: mmToTwips(cell.paddingMm.left),
              right: mmToTwips(cell.paddingMm.right),
            }
          : {
              top: mmToTwips(1.8),
              bottom: mmToTwips(1.8),
              left: mmToTwips(2.5),
              right: mmToTwips(2.5),
            };

        return new TableCell({
          width: { size: cellWidthTwips, type: WidthType.DXA },
          columnSpan: cell.colSpan,
          rowSpan: cell.rowSpan,
          verticalAlign:
            cell.verticalAlign === 'center'
              ? VerticalAlign.CENTER
              : cell.verticalAlign === 'bottom'
              ? VerticalAlign.BOTTOM
              : VerticalAlign.TOP,
          shading: cell.backgroundColorHex
            ? { type: ShadingType.CLEAR, fill: toHex(cell.backgroundColorHex) }
            : undefined,
          borders: cellBorders,
          margins,
          children: children.length > 0 ? children : [new Paragraph({ children: [] })],
        });
      });

      return new TableRow({
        cantSplit: row.cantSplit ?? true,
        tableHeader: row.isHeader ?? false,
        height:
          row.heightPt !== undefined
            ? { value: ptToTwips(row.heightPt), rule: HeightRule.EXACT }
            : undefined,
        children: cells,
      });
    });

    return new Table({
      width: { size: totalWidthTwips, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: colTwips,
      borders: hasExplicitTableBorders ? tableBorders : undefined,
      alignment: AlignmentType.CENTER,
      indent: { size: 0, type: WidthType.DXA },
      rows,
    });
  }

  private buildHeader(model: DocumentModel): Header {
    return new Header({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: model.header.stateTitle.toUpperCase(),
              bold: true,
              size: ptToHalfPt(9.5),
              font: model.styles.fontFamily,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: model.header.schoolName.toUpperCase(),
              bold: true,
              size: ptToHalfPt(10),
              font: model.styles.fontFamily,
            }),
          ],
        }),
      ],
    });
  }

  private buildFooter(model: DocumentModel): Footer {
    return new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            new TextRun({
              text: `${model.footer.leftText || ''}   |   Página `,
              size: ptToHalfPt(8.5),
              color: '64748B',
              font: model.styles.fontFamily,
            }),
            new TextRun({
              children: [PageNumber.CURRENT],
              size: ptToHalfPt(8.5),
              color: '64748B',
              font: model.styles.fontFamily,
            }),
            new TextRun({
              text: ' de ',
              size: ptToHalfPt(8.5),
              color: '64748B',
              font: model.styles.fontFamily,
            }),
            new TextRun({
              children: [PageNumber.TOTAL_PAGES],
              size: ptToHalfPt(8.5),
              color: '64748B',
              font: model.styles.fontFamily,
            }),
          ],
        }),
      ],
    });
  }

  private getAlignment(align?: string): (typeof AlignmentType)[keyof typeof AlignmentType] {
    switch (align) {
      case 'center':
        return AlignmentType.CENTER;
      case 'right':
        return AlignmentType.RIGHT;
      case 'justify':
        return AlignmentType.JUSTIFIED;
      default:
        return AlignmentType.LEFT;
    }
  }
}
