/**
 * TaskFlow — Simple Markdown Renderer
 */

export function renderMarkdown(text: string): string {
  if (!text) return '';
  let html = text
    // Headers
    .replace(/^### (.+)$/gm, '<h4 style="margin:8px 0 4px;font-size:14px">$1</h4>')
    .replace(/^## (.+)$/gm, '<h3 style="margin:10px 0 6px;font-size:16px;font-weight:600">$1</h3>')
    .replace(/^# (.+)$/gm, '<h2 style="margin:12px 0 8px;font-size:18px;font-weight:700">$1</h2>')
    // Bold & italic
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Inline code
    .replace(/`(.+?)`/g, '<code style="background:#f5f5f5;padding:2px 6px;border-radius:3px;font-size:12px">$1</code>')
    // Links
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
    // Unordered lists
    .replace(/^- (.+)$/gm, '<li style="margin:2px 0">$1</li>')
    .replace(/(<li[\s\S]*?<\/li>)/g, (match) => {
      if (!match.includes('<ul>')) return `<ul style="padding-left:20px;margin:4px 0">${match}</ul>`;
      return match;
    })
    // Ordered lists
    .replace(/^\d+\. (.+)$/gm, '<li style="margin:2px 0">$1</li>')
    // Blockquote
    .replace(/^> (.+)$/gm, '<blockquote style="border-left:3px solid #1677ff;padding:4px 12px;margin:8px 0;color:#888">$1</blockquote>')
    // Horizontal rule
    .replace(/^---$/gm, '<hr style="border:none;border-top:1px solid #f0f0f0;margin:12px 0" />')
    // Line breaks (double newline = paragraph)
    .replace(/\n\n/g, '</p><p style="margin:6px 0">')
    // Single newline = <br>
    .replace(/\n/g, '<br />');
  return `<p style="margin:6px 0">${html}</p>`;
}
