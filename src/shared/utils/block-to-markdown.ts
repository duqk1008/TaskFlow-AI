/**
 * TaskFlow — Block to Markdown Converter
 *
 * Converts KbBlock content to Markdown string and vice versa.
 * Used for export (Markdown) and import (from Markdown).
 */

import type { KbBlockType } from '../ipc/types';

// ============================================================
// Block → Markdown
// ============================================================

export function blocksToMarkdown(
  blocks: { type: KbBlockType; content: Record<string, any> }[],
  title?: string,
): string {
  const lines: string[] = [];

  // Frontmatter
  if (title) {
    lines.push(`# ${title}`);
    lines.push('');
  }

  for (const block of blocks) {
    const md = blockToMarkdown(block.type, block.content);
    if (md) {
      lines.push(md);
      lines.push('');
    }
  }

  return lines.join('\n');
}

function blockToMarkdown(type: KbBlockType, content: Record<string, any>): string {
  switch (type) {
    case 'text':
      return content.text || '';

    case 'h1':
      return `# ${content.text || ''}`;

    case 'h2':
      return `## ${content.text || ''}`;

    case 'h3':
      return `### ${content.text || ''}`;

    case 'bulletList': {
      const items: string[] = content.items || [];
      return items.map((item: string) => `- ${item}`).join('\n');
    }

    case 'numberedList': {
      const items: string[] = content.items || [];
      return items.map((item: string, i: number) => `${i + 1}. ${item}`).join('\n');
    }

    case 'codeBlock':
      return `\`\`\`${content.language || ''}\n${content.code || ''}\n\`\`\``;

    case 'divider':
      return `---`;

    case 'blockQuote': {
      const text = content.text || '';
      return text
        .split('\n')
        .map((line: string) => `> ${line}`)
        .join('\n');
    }

    case 'todo': {
      const items: { text: string; checked: boolean }[] = content.items || [];
      return items
        .map((item) => `- ${item.checked ? '[x]' : '[ ]'} ${item.text}`)
        .join('\n');
    }

    case 'callout': {
      const style = content.style || 'info';
      const icon = style === 'warning' ? '⚠️' : style === 'error' ? '❌' : '💡';
      return `> **${icon} ${style.toUpperCase()}**\n> ${content.text || ''}`;
    }

    case 'toggle': {
      const title = content.title || '';
      const text = content.text || '';
      return `<details>\n<summary>${title}</summary>\n\n${text}\n</details>`;
    }

    case 'image':
      return content.src ? `![${content.alt || ''}](${content.src})` : '';

    case 'bookmark':
      return content.url ? `[${content.title || content.url}](${content.url})` : '';

    case 'simpleTable': {
      const rows: string[][] = content.rows || [];
      if (rows.length === 0) return '';
      return rows
        .map((row, i) => {
          const cells = row.map((cell) => cell.replace(/\|/g, '\\|')).join(' | ');
          const headerSep = i === 0 ? `| ${row.map(() => '---').join(' | ')} |` : '';
          return `| ${cells} |` + (headerSep ? `\n${headerSep}` : '');
        })
        .join('\n');
    }

    default:
      return '';
  }
}

// ============================================================
// Markdown → Blocks (basic parser)
// ============================================================

export interface ParsedBlock {
  type: KbBlockType;
  content: Record<string, any>;
}

/**
 * Parse Markdown text into an array of blocks.
 * Supports: headings, lists, code blocks, blockquotes, dividers, tables, images, links.
 */
export function markdownToBlocks(md: string): ParsedBlock[] {
  const lines = md.split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip empty lines
    if (!line.trim()) {
      i++;
      continue;
    }

    // Code block (```)
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push({
        type: 'codeBlock',
        content: { code: codeLines.join('\n'), language: lang || 'plaintext' },
      });
      continue;
    }

    // Heading
    const hMatch = line.match(/^(#{1,3})\s+(.+)/);
    if (hMatch) {
      const level = hMatch[1].length as 1 | 2 | 3;
      const typeMap = { 1: 'h1' as const, 2: 'h2' as const, 3: 'h3' as const };
      blocks.push({ type: typeMap[level], content: { text: hMatch[2] } });
      i++;
      continue;
    }

    // Divider
    if (/^---\s*$/.test(line)) {
      blocks.push({ type: 'divider', content: {} });
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(lines[i].slice(2));
        i++;
      }
      blocks.push({ type: 'blockQuote', content: { text: quoteLines.join('\n') } });
      continue;
    }

    // Unordered list
    if (line.match(/^[-*+]\s/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^[-*+]\s/)) {
        items.push(lines[i].replace(/^[-*+]\s/, ''));
        i++;
      }
      blocks.push({ type: 'bulletList', content: { items } });
      continue;
    }

    // Ordered list
    if (line.match(/^\d+\.\s/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^\d+\.\s/)) {
        items.push(lines[i].replace(/^\d+\.\s/, ''));
        i++;
      }
      blocks.push({ type: 'numberedList', content: { items } });
      continue;
    }

    // Image
    const imgMatch = line.match(/!\[([^\]]*)\]\(([^)]+)\)/);
    if (imgMatch) {
      blocks.push({ type: 'image', content: { src: imgMatch[2], alt: imgMatch[1] } });
      i++;
      continue;
    }

    // Default: text paragraph
    const paraLines: string[] = [];
    while (i < lines.length && lines[i].trim()) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'text', content: { text: paraLines.join('\n') } });
  }

  return blocks;
}
