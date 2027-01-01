export type BlockType = 'paragraph' | 'heading' | 'table' | 'divider' | 'pageBreak';

export interface DocTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  colorHex?: string;
  shadingHex?: string;
  borderHex?: string;
  fontSizePt?: number;
}

export interface DocRichParagraph {
  runs: DocTextRun[];
  align?: 'left' | 'center' | 'right' | 'justify';
  indentLeftPt?: number;
  firstLineIndentPt?: number;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  lineSpacing?: number;
  shadingHex?: string;
  borderLeft?: { colorHex: string; sizePt: number };
  borderBottom?: { colorHex: string; sizePt: number };
}

export interface DocBorderSpec {
  style: 'solid' | 'none' | 'dashed';
  colorHex?: string;
  sizePt?: number;
}

export interface DocImageSpec {
  base64DataUri: string;
  widthPt: number;
  heightPt?: number;
  align?: 'left' | 'center' | 'right';
}

export interface DocParagraphBlock {
  type: 'paragraph';
  text: string;
  runs?: DocTextRun[];
  align?: 'left' | 'center' | 'right' | 'justify';
  bold?: boolean;
  italic?: boolean;
  fontSizePt?: number;
  colorHex?: string;
  backgroundColorHex?: string;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
}

export interface DocHeadingBlock {
  type: 'heading';
  level: 1 | 2 | 3;
  text: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  colorHex?: string;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
}

export interface DocDividerBlock {
  type: 'divider';
  colorHex: string;
  sizePt: number;
  style?: 'solid' | 'dashed';
  spaceBeforePt?: number;
  spaceAfterPt?: number;
}

export interface DocTableCell {
  text: string;
  paragraphs?: DocRichParagraph[];
  image?: DocImageSpec;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right' | 'justify';
  verticalAlign?: 'top' | 'center' | 'bottom';
  colSpan?: number;
  rowSpan?: number;
  backgroundColorHex?: string;
  textColorHex?: string;
  fontSizePt?: number;
  paddingMm?: { top: number; bottom: number; left: number; right: number };
  paddingPt?: { top: number; bottom: number; left: number; right: number };
  borders?: {
    top?: DocBorderSpec;
    bottom?: DocBorderSpec;
    left?: DocBorderSpec;
    right?: DocBorderSpec;
  };
  borderTop?: boolean;
  borderBottom?: boolean;
  borderLeft?: boolean;
  borderRight?: boolean;
}

export interface DocTableRow {
  isHeader?: boolean;
  cantSplit?: boolean;
  heightPt?: number;
  backgroundColorHex?: string;
  cells: DocTableCell[];
}

export interface DocTableBlock {
  type: 'table';
  colWidthsPercent: number[];
  colWidthsTwips?: number[];
  rows: DocTableRow[];
  cantSplit?: boolean;
  borders?: {
    outer?: DocBorderSpec;
    inner?: DocBorderSpec;
    top?: DocBorderSpec;
    bottom?: DocBorderSpec;
    left?: DocBorderSpec;
    right?: DocBorderSpec;
  };
  spaceBeforePt?: number;
  spaceAfterPt?: number;
}

export interface DocPageBreakBlock {
  type: 'pageBreak';
}

export type DocBlock =
  | DocParagraphBlock
  | DocHeadingBlock
  | DocTableBlock
  | DocDividerBlock
  | DocPageBreakBlock;

export interface PageConfig {
  paperSize: 'A4';
  widthMm: number;
  heightMm: number;
  orientation: 'portrait' | 'landscape';
  marginsMm: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
}

export interface DocumentHeaderConfig {
  schoolName: string;
  regionalDirectorate: string;
  stateTitle: string;
  showLogo?: boolean;
  hideRunningHeader?: boolean;
}

export interface DocumentFooterConfig {
  showPageNumbers: boolean;
  leftText?: string;
  rightText?: string;
  hideRunningFooter?: boolean;
}

export interface DocumentStyleConfig {
  fontFamily: string;
  baseFontSizePt: number;
  primaryColorHex: string;
  lineSpacing: number;
}

export interface DocumentModel {
  metadata: {
    title: string;
    docente: string;
    escola: string;
    componente: string;
    serie: string;
    bimestre: string;
    format: 'campinas-leste' | 'campinas-leste-custom' | 'ava-efape';
    createdAt: string;
  };
  page: PageConfig;
  header: DocumentHeaderConfig;
  footer: DocumentFooterConfig;
  styles: DocumentStyleConfig;
  blocks: DocBlock[];
}
