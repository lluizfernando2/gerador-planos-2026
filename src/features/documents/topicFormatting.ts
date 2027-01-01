import type { DocRichParagraph, DocTextRun } from './model/DocumentModel';

export interface TopicHtmlItem {
  html: string;
  isPriority?: boolean;
  priorityBadgeHtml?: string;
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return String(input)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&middot;/gi, '·')
    .replace(/&bull;/gi, '•')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function escapePlainHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasLeadingNumberOrMarker(fragment: string): boolean {
  const visible = decodeHtmlEntities(fragment.replace(/<[^>]*>/g, '')).trim();
  return /^(?:[•◦▪\-*]\s*)?\d+[.)]\s/.test(visible);
}

function stripLeadingListPrefix(fragment: string): string {
  return fragment
    .replace(/^(\s*)<(?:strong|b)[^>]*>\s*\d+[.)]\s*<\/(?:strong|b)>\s*/i, '$1')
    .replace(/^(\s*)(?:[•◦▪]\s*)+/, '$1')
    .replace(/^(\s*)\d+[.)]\s+/, '$1');
}

export function cleanInlineBulletChars(text: string): string {
  return String(text || '')
    .replace(/^[•◦▪]\s*/gm, '')
    .replace(/(\s)[•◦▪]\s+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Splits multi-topic plain text on newlines or `; ` while keeping single sentences
 * (like "C- Estudo dirigido;" or "Não se aplica") intact.
 */
export function splitPlainTextIntoTopics(text: string): string[] {
  const cleaned = decodeHtmlEntities(String(text || ''))
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!cleaned) return [];

  const byNewline = cleaned
    .split(/\n+/)
    .map((part) => part.replace(/^[•◦▪\-*]\s*/, '').replace(/^;\s*/, '').replace(/;+$/, '').trim())
    .filter(Boolean);

  if (byNewline.length > 1) {
    return byNewline;
  }

  const single = byNewline[0];
  if (single.includes(';')) {
    const bySemi = single
      .split(/;\s+/)
      .map((part) => part.replace(/;+$/, '').replace(/^[•◦▪\-*]\s*/, '').trim())
      .filter(Boolean);
    if (bySemi.length > 1) {
      return bySemi;
    }
  }

  return [single];
}

/**
 * Renders an array of topic HTML items either with bullet markers + numbering (• 1., • 2., ...)
 * or as clean separated paragraphs without markers/numbering.
 */
export function formatTopicListHtml(
  items: TopicHtmlItem[],
  useMarkersAndNumbering: boolean,
  options?: { listMargin?: string; itemMarginBottomPt?: number }
): string {
  if (!items || items.length === 0) return '';
  const listMargin = options?.listMargin ?? '0';
  const mb = options?.itemMarginBottomPt ?? 4;

  if (useMarkersAndNumbering) {
    const liHtml = items
      .map((item, idx) => {
        const badge = item.priorityBadgeHtml || '';
        const cleanedBody = item.html.replace(/\s*[•◦▪]\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
        const alreadyNum = hasLeadingNumberOrMarker(cleanedBody);
        const numPrefix = alreadyNum ? '' : `<strong>${idx + 1}.</strong> `;
        if (item.isPriority) {
          return `<li style="margin-bottom: ${mb}pt; text-align: justify; background-color: #FFFBEB; border-left: 3px solid #D97706; padding: 2pt 5pt; border-radius: 2px;">${numPrefix}${badge}${cleanedBody}</li>`;
        }
        return `<li style="margin-bottom: ${mb}pt; text-align: justify;">${numPrefix}${badge}${cleanedBody}</li>`;
      })
      .join('');
    return `<ul style="margin: ${listMargin}; padding-left: 16pt; list-style-type: disc;">${liHtml}</ul>`;
  }

  const pHtml = items
    .map((item) => {
      const badge = item.priorityBadgeHtml || '';
      const cleanBody = stripLeadingListPrefix(item.html)
        .replace(/\s*[•◦▪]\s*/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (item.isPriority) {
        return `<p style="margin: 0 0 ${mb}pt 0; text-align: justify; background-color: #FFFBEB; border-left: 3px solid #D97706; padding: 2pt 5pt; border-radius: 2px;">${badge}${cleanBody}</p>`;
      }
      return `<p style="margin: 0 0 ${mb}pt 0; text-align: justify;">${badge}${cleanBody}</p>`;
    })
    .join('');
  return `<div style="margin: ${listMargin};">${pHtml}</div>`;
}

function stripInlineBulletGlyphsFromHtml(fragment: string): string {
  // Replace inline bullet glyphs only in text nodes outside HTML tags
  return fragment
    .split(/(<[^>]*>)/g)
    .map((part) => {
      if (part.startsWith('<') && part.endsWith('>')) return part;
      return part.replace(/\s*[•◦▪]\s*/g, ' ').replace(/\s{2,}/g, ' ');
    })
    .join('')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

/**
 * Formats existing HTML cell content (including <ul><li>...</li></ul> and optional plain multi-topic strings)
 * to apply or remove bullet markers (•) and numbering (1., 2., 3.).
 */
export function applyTopicFormattingToCellHtml(
  rawHtml: string,
  useMarkersAndNumbering: boolean,
  splitPlainSemicolons = false
): string {
  const input = String(rawHtml || '').trim();
  if (!input) return '';

  const hasListMarkup = /<(?:ul|ol)\b[^>]*>[\s\S]*?<\/(?:ul|ol)>/i.test(input);
  if (hasListMarkup) {
    return input.replace(
      /<(?:ul|ol)\b([^>]*)>([\s\S]*?)<\/(?:ul|ol)>/gi,
      (_match, _ulAttrs: string, inner: string) => {
        const items: Array<{ style: string; content: string }> = [];
        const liRegex = /<li\b([^>]*)>([\s\S]*?)<\/li>/gi;
        let liMatch: RegExpExecArray | null;
        while ((liMatch = liRegex.exec(inner)) !== null) {
          const attrs = liMatch[1] || '';
          const styleMatch = attrs.match(/style\s*=\s*"([^"]*)"/i) || attrs.match(/style\s*=\s*'([^']*)'/i);
          const style = styleMatch ? styleMatch[1].trim() : '';
          const content = stripInlineBulletGlyphsFromHtml(liMatch[2].trim());
          if (content) {
            items.push({ style, content });
          }
        }
        if (items.length === 0) return inner;

        if (useMarkersAndNumbering) {
          const lis = items
            .map((it, idx) => {
              const styleParts = it.style ? `${it.style.replace(/;+$/, '')};` : '';
              const finalStyle = `${styleParts} margin-bottom: 4pt; text-align: justify;`.trim();
              const numPrefix = hasLeadingNumberOrMarker(it.content)
                ? ''
                : `<strong>${idx + 1}.</strong> `;
              return `<li style="${finalStyle}">${numPrefix}${it.content}</li>`;
            })
            .join('');
          return `<ul style="margin: 2pt 0 4pt 0; padding-left: 16pt; list-style-type: disc;">${lis}</ul>`;
        }

        const ps = items
          .map((it) => {
            const cleanStyle = it.style
              .replace(/margin-bottom\s*:[^;]*;?/gi, '')
              .replace(/margin\s*:[^;]*;?/gi, '')
              .replace(/list-style-type\s*:[^;]*;?/gi, '')
              .trim()
              .replace(/;+$/, '');
            const styleStr = cleanStyle
              ? `${cleanStyle}; margin: 0 0 4pt 0; text-align: justify;`
              : 'margin: 0 0 4pt 0; text-align: justify;';
            return `<p style="${styleStr}">${stripLeadingListPrefix(stripInlineBulletGlyphsFromHtml(it.content))}</p>`;
          })
          .join('');
        return `<div style="margin: 2pt 0 4pt 0;">${ps}</div>`;
      }
    );
  }

  // No <ul>/<ol>: check if plain text contains multiple topics
  const hasBlockTags = /<(?:table|div|p|h[1-6])\b/i.test(input);
  if (!hasBlockTags && (splitPlainSemicolons || input.includes('\n'))) {
    const plain = decodeHtmlEntities(input.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')).trim();
    const topics = splitPlainTextIntoTopics(plain);
    if (topics.length > 1) {
      return formatTopicListHtml(
        topics.map((t) => ({ html: escapePlainHtml(t) })),
        useMarkersAndNumbering
      );
    }
  }

  return useMarkersAndNumbering ? input : stripInlineBulletGlyphsFromHtml(input);
}

interface InlineStyleState {
  bold: boolean;
  italic: boolean;
  colorHex?: string;
  shadingHex?: string;
  borderHex?: string;
  fontSizePt?: number;
}

function parseColorToHex(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const val = raw.trim().toLowerCase();
  const hexMatch = val.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3) {
      return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
    }
    return `#${h.toUpperCase()}`;
  }
  const named: Record<string, string> = {
    black: '#000000',
    white: '#FFFFFF',
    red: '#DC2626',
    navy: '#002060',
  };
  return named[val];
}

function extractStyleProp(styleStr: string, propName: string): string | undefined {
  const re = new RegExp(`(?:^|;)\\s*${propName}\\s*:\\s*([^;]+)`, 'i');
  const m = styleStr.match(re);
  return m ? m[1].trim() : undefined;
}

function parseInlineRuns(htmlFragment: string, baseState: InlineStyleState): DocTextRun[] {
  const runs: DocTextRun[] = [];
  const stack: InlineStyleState[] = [{ ...baseState }];
  const current = () => stack[stack.length - 1];

  const tokenRegex = /(<\/?[a-zA-Z0-9]+(?:\s+[^>]*)?>|[^<]+)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(htmlFragment)) !== null) {
    const token = match[1];
    if (!token) continue;

    if (token.startsWith('<!--')) continue;

    if (token.startsWith('</')) {
      const tag = token.replace(/^<\/\s*([a-zA-Z0-9]+).*/, '$1').toLowerCase();
      if (['strong', 'b', 'em', 'i', 'span'].includes(tag) && stack.length > 1) {
        stack.pop();
      }
      continue;
    }

    if (token.startsWith('<')) {
      const tagMatch = token.match(/^<\s*([a-zA-Z0-9]+)/);
      const tag = tagMatch ? tagMatch[1].toLowerCase() : '';
      if (tag === 'br') {
        runs.push({ text: '\n', fontSizePt: current().fontSizePt });
        continue;
      }
      if (['strong', 'b', 'em', 'i', 'span'].includes(tag)) {
        const next: InlineStyleState = { ...current() };
        if (tag === 'strong' || tag === 'b') next.bold = true;
        if (tag === 'em' || tag === 'i') next.italic = true;
        const styleAttr =
          token.match(/style\s*=\s*"([^"]*)"/i)?.[1] ||
          token.match(/style\s*=\s*'([^']*)'/i)?.[1] ||
          '';
        if (styleAttr) {
          const fw = extractStyleProp(styleAttr, 'font-weight');
          if (fw && (fw.includes('bold') || parseInt(fw, 10) >= 600)) next.bold = true;
          const fs = extractStyleProp(styleAttr, 'font-style');
          if (fs && fs.includes('italic')) next.italic = true;
          const color = parseColorToHex(extractStyleProp(styleAttr, 'color'));
          if (color) next.colorHex = color;
          const bg = parseColorToHex(extractStyleProp(styleAttr, 'background-color'));
          if (bg) next.shadingHex = bg;
          const borderVal = extractStyleProp(styleAttr, 'border');
          if (borderVal) {
            const bHex = borderVal.match(/#[0-9a-f]{3,6}/i)?.[0];
            if (bHex) next.borderHex = parseColorToHex(bHex);
          }
          const sizeStr = extractStyleProp(styleAttr, 'font-size');
          if (sizeStr) {
            const ptMatch = sizeStr.match(/([\d.]+)\s*pt/i);
            if (ptMatch) {
              const parsed = parseFloat(ptMatch[1]);
              if (Number.isFinite(parsed) && parsed > 0) next.fontSizePt = parsed;
            }
          }
        }
        stack.push(next);
      }
      continue;
    }

    const decoded = decodeHtmlEntities(token);
    if (!decoded) continue;
    const normalized = decoded.replace(/[ \t\r\n]+/g, ' ');
    if (normalized === ' ' && runs.length === 0) continue;

    const st = current();
    runs.push({
      text: normalized,
      bold: st.bold || undefined,
      italic: st.italic || undefined,
      colorHex: st.colorHex,
      shadingHex: st.shadingHex,
      borderHex: st.borderHex,
      fontSizePt: st.fontSizePt,
    });
  }

  // Trim leading whitespace of first run and trailing whitespace of last run
  while (runs.length > 0 && runs[0].text.trim() === '') runs.shift();
  while (runs.length > 0 && runs[runs.length - 1].text.trim() === '') runs.pop();
  if (runs.length > 0) {
    runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, '') };
    const lastIdx = runs.length - 1;
    runs[lastIdx] = { ...runs[lastIdx], text: runs[lastIdx].text.replace(/\s+$/, '') };
  }

  // Convert trailing newline tokens cleanly handled by callers
  return runs;
}

function splitRunsOnNewline(runs: DocTextRun[]): DocTextRun[][] {
  const groups: DocTextRun[][] = [[]];
  for (const run of runs) {
    if (!run.text.includes('\n')) {
      groups[groups.length - 1].push(run);
      continue;
    }
    const parts = run.text.split('\n');
    parts.forEach((part, idx) => {
      if (part) {
        groups[groups.length - 1].push({ ...run, text: part });
      }
      if (idx < parts.length - 1) {
        groups.push([]);
      }
    });
  }
  return groups.filter((g) => g.length > 0);
}

/**
 * Parses cell HTML (including headings, <ul><li> with priority styles, <p>, <br>, bold/italic/badge spans)
 * into structured DocRichParagraph[] for faithful DOCX and PDF cloning.
 */
export function parseRichCellHtmlToParagraphs(
  rawHtml: string,
  options: {
    useMarkersAndNumbering: boolean;
    baseFontSizePt: number;
    defaultAlign?: 'left' | 'justify' | 'center' | 'right';
    defaultColorHex?: string;
    defaultBold?: boolean;
    defaultItalic?: boolean;
    splitPlainSemicolons?: boolean;
    lineSpacing?: number;
  }
): DocRichParagraph[] {
  const formattedHtml = applyTopicFormattingToCellHtml(
    rawHtml,
    options.useMarkersAndNumbering,
    options.splitPlainSemicolons ?? false
  );

  const baseState: InlineStyleState = {
    bold: Boolean(options.defaultBold),
    italic: Boolean(options.defaultItalic),
    colorHex: options.defaultColorHex,
    fontSizePt: options.baseFontSizePt,
  };
  const align = options.defaultAlign || 'justify';
  const paragraphs: DocRichParagraph[] = [];

  if (!formattedHtml.trim()) {
    return [{ runs: [{ text: '', fontSizePt: options.baseFontSizePt }], align }];
  }

  // Handle sequential blocks: headings/strong labels, ul/ol lists, p/div blocks, or leftover text
  const blockRegex =
    /(<(?:ul|ol)\b[^>]*>[\s\S]*?<\/(?:ul|ol)>|<p\b[^>]*>[\s\S]*?<\/p>|<div\b[^>]*>[\s\S]*?<\/div>|<strong\b[^>]*>[\s\S]*?<\/strong>(?=\s*<(?:ul|ol|div|p)\b))/gi;

  let cursor = 0;
  let match: RegExpExecArray | null;

  const pushFragmentParagraphs = (fragment: string, extra?: Partial<DocRichParagraph>) => {
    const styleAttr =
      fragment.match(/^<[a-z0-9]+\s+[^>]*style\s*=\s*"([^"]*)"/i)?.[1] ||
      fragment.match(/^<[a-z0-9]+\s+[^>]*style\s*=\s*'([^']*)'/i)?.[1] ||
      '';
    const bgHex = parseColorToHex(extractStyleProp(styleAttr, 'background-color'));
    const borderLeftRaw = extractStyleProp(styleAttr, 'border-left');
    const borderLeftColor = borderLeftRaw
      ? parseColorToHex(borderLeftRaw.match(/#[0-9a-f]{3,6}/i)?.[0])
      : undefined;

    const runs = parseInlineRuns(fragment, baseState);
    const lines = splitRunsOnNewline(runs);
    for (const lineRuns of lines) {
      if (lineRuns.length === 0) continue;
      paragraphs.push({
        runs: lineRuns,
        align: extra?.align ?? align,
        indentLeftPt: extra?.indentLeftPt,
        firstLineIndentPt: extra?.firstLineIndentPt,
        spaceBeforePt: extra?.spaceBeforePt ?? 0,
        spaceAfterPt: extra?.spaceAfterPt ?? 3,
        lineSpacing: options.lineSpacing,
        shadingHex: extra?.shadingHex ?? bgHex,
        borderLeft:
          extra?.borderLeft ?? (borderLeftColor ? { colorHex: borderLeftColor, sizePt: 2.5 } : undefined),
      });
    }
  };

  while ((match = blockRegex.exec(formattedHtml)) !== null) {
    const before = formattedHtml.slice(cursor, match.index).trim();
    if (before && before.replace(/<[^>]*>/g, '').trim()) {
      pushFragmentParagraphs(before, { spaceAfterPt: 2 });
    }

    const block = match[1];
    const lower = block.toLowerCase();

    if (lower.startsWith('<ul') || lower.startsWith('<ol')) {
      const liRegex = /<li\b([^>]*)>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      let idx = 0;
      while ((liMatch = liRegex.exec(block)) !== null) {
        const attrs = liMatch[1] || '';
        const liStyle =
          attrs.match(/style\s*=\s*"([^"]*)"/i)?.[1] ||
          attrs.match(/style\s*=\s*'([^']*)'/i)?.[1] ||
          '';
        const inner = liMatch[2].trim();
        if (!inner) continue;

        const bgHex = parseColorToHex(extractStyleProp(liStyle, 'background-color'));
        const borderLeftRaw = extractStyleProp(liStyle, 'border-left');
        const borderLeftColor = borderLeftRaw
          ? parseColorToHex(borderLeftRaw.match(/#[0-9a-f]{3,6}/i)?.[0])
          : undefined;

        const runs = parseInlineRuns(inner, baseState);
        if (runs.length === 0) continue;

        if (options.useMarkersAndNumbering) {
          const alreadyHasBullet = runs[0].text.startsWith('•');
          if (!alreadyHasBullet) {
            runs.unshift({
              text: '• ',
              bold: true,
              fontSizePt: options.baseFontSizePt,
              colorHex: options.defaultColorHex || '#000000',
            });
          }
          // Ensure numbering run exists right after bullet
          const combinedStart = runs.map((r) => r.text).join('').trim();
          if (!/^•\s*\d+[.)]\s/.test(combinedStart)) {
            runs.splice(1, 0, {
              text: `${idx + 1}. `,
              bold: true,
              fontSizePt: options.baseFontSizePt,
              colorHex: options.defaultColorHex || '#000000',
            });
          }
        }

        paragraphs.push({
          runs,
          align,
          indentLeftPt: options.useMarkersAndNumbering ? 10 : 0,
          spaceBeforePt: 0,
          spaceAfterPt: 3,
          lineSpacing: options.lineSpacing,
          shadingHex: bgHex,
          borderLeft: borderLeftColor ? { colorHex: borderLeftColor, sizePt: 2.5 } : undefined,
        });
        idx++;
      }
    } else if (lower.startsWith('<div')) {
      // A wrapper div may contain <p> children or inline text
      const innerMatch = block.match(/^<div\b[^>]*>([\s\S]*)<\/div>$/i);
      const inner = innerMatch ? innerMatch[1] : block;
      if (/<p\b/i.test(inner)) {
        const subParagraphs = parseRichCellHtmlToParagraphs(inner, {
          ...options,
          splitPlainSemicolons: false,
        });
        paragraphs.push(...subParagraphs);
      } else {
        pushFragmentParagraphs(block, { spaceAfterPt: 3 });
      }
    } else if (lower.startsWith('<strong')) {
      pushFragmentParagraphs(block, { spaceBeforePt: 3, spaceAfterPt: 2, align: 'left' });
    } else {
      pushFragmentParagraphs(block, { spaceAfterPt: 3 });
    }

    cursor = match.index + block.length;
  }

  const tail = formattedHtml.slice(cursor).trim();
  if (tail && tail.replace(/<[^>]*>/g, '').trim()) {
    pushFragmentParagraphs(tail, { spaceAfterPt: 2 });
  }

  if (paragraphs.length === 0) {
    const plain = decodeHtmlEntities(formattedHtml.replace(/<[^>]*>/g, '')).trim();
    return [{ runs: [{ text: plain, ...baseState }], align }];
  }

  return paragraphs;
}
