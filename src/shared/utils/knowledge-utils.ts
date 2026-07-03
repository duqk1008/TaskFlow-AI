/**
 * TaskFlow — Knowledge Base Utility Functions
 *
 * Pure functions for building page trees, filtering, and block content defaults.
 */

import type { KbPage, KbBlockType } from '../ipc/types';

// ============================================================
// Tree Building
// ============================================================

export interface TreeNode {
  key: string;
  title: string;
  icon?: string;
  isFavorite: boolean;
  children: TreeNode[];
  parentId: string | null;
}

/**
 * Convert a flat list of KbPage objects into a nested tree structure.
 * Pages without a parent (parentId === null) become root nodes.
 */
export function buildPageTree(pages: KbPage[]): TreeNode[] {
  const pageMap = new Map<string, KbPage & { children: KbPage[] }>();

  // Initialize all pages with empty children arrays (shallow copy to avoid mutation)
  for (const page of pages) {
    pageMap.set(page.id, { ...page, children: [] });
  }

  // Build parent-child relationships
  const roots: KbPage[] = [];
  for (const page of pageMap.values()) {
    if (page.parentId && pageMap.has(page.parentId)) {
      const parent = pageMap.get(page.parentId)!;
      parent.children.push(page);
    } else {
      roots.push(page);
    }
  }

  // Sort by sortOrder
  roots.sort((a, b) => a.sortOrder - b.sortOrder);

  // Convert to TreeNode format (recursive)
  function toTreeNode(page: KbPage & { children: KbPage[] }): TreeNode {
    const children = (page as any).children || [];
    children.sort((a: KbPage, b: KbPage) => a.sortOrder - b.sortOrder);

    return {
      key: page.id,
      title: page.title,
      icon: page.icon || undefined,
      isFavorite: page.isFavorite,
      parentId: page.parentId,
      children: children.map((child: KbPage & { children: KbPage[] }) => toTreeNode(child)),
    };
  }

  return roots.map((page) => toTreeNode(page as KbPage & { children: KbPage[] }));
}

/**
 * Get a flat list of favorite pages.
 */
export function getFavoritePages(pages: KbPage[]): KbPage[] {
  return pages.filter((p) => p.isFavorite).sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Filter pages by matching title against a search query.
 */
export function filterPagesBySearch(pages: KbPage[], query: string): KbPage[] {
  const q = query.toLowerCase().trim();
  if (!q) return pages;
  return pages.filter((p) => p.title.toLowerCase().includes(q));
}

/**
 * Find all descendant page IDs for a given page (for delete confirmation, etc.)
 */
export function getDescendantIds(pages: KbPage[], pageId: string): string[] {
  const children = pages.filter((p) => p.parentId === pageId);
  const ids: string[] = [];
  for (const child of children) {
    ids.push(child.id);
    ids.push(...getDescendantIds(pages, child.id));
  }
  return ids;
}

// ============================================================
// Block Content Defaults
// ============================================================

const BLOCK_TYPE_LABELS: Record<KbBlockType, { label: string; icon: string }> = {
  text: { label: '文本', icon: 'Aa' },
  h1: { label: '标题 1', icon: 'H1' },
  h2: { label: '标题 2', icon: 'H2' },
  h3: { label: '标题 3', icon: 'H3' },
  bulletList: { label: '无序列表', icon: '•' },
  numberedList: { label: '有序列表', icon: '1.' },
  codeBlock: { label: '代码块', icon: '</>' },
  divider: { label: '分割线', icon: '—' },
  blockQuote: { label: '引用', icon: '"' },
  todo: { label: '待办列表', icon: '☑' },
  callout: { label: '提示框', icon: '💡' },
  toggle: { label: '折叠块', icon: '▶' },
  image: { label: '图片', icon: '🖼' },
  bookmark: { label: '网页书签', icon: '🔗' },
  simpleTable: { label: '简单表格', icon: '⊞' },
};

export { BLOCK_TYPE_LABELS };

/**
 * Get the default content for a given block type.
 */
export function getDefaultBlockContent(type: KbBlockType): Record<string, any> {
  switch (type) {
    case 'text':
      return { text: '' };
    case 'h1':
      return { text: '' };
    case 'h2':
      return { text: '' };
    case 'h3':
      return { text: '' };
    case 'bulletList':
      return { items: [''] };
    case 'numberedList':
      return { items: [''] };
    case 'codeBlock':
      return { code: '', language: 'plaintext' };
    case 'divider':
      return {};
    case 'blockQuote':
      return { text: '' };
    case 'todo':
      return { items: [{ text: '', checked: false }] };
    case 'callout':
      return { text: '', style: 'info' };
    case 'toggle':
      return { title: '', text: '', expanded: true };
    case 'image':
      return { src: '', alt: '', caption: '', width: 'auto' };
    case 'bookmark':
      return { url: '', title: '', desc: '', favicon: '' };
    case 'simpleTable':
      return { rows: [['', ''], ['', '']] };
    default:
      return { text: '' };
  }
}

/**
 * Check if a block type is a heading type.
 */
export function isHeadingType(type: KbBlockType): boolean {
  return type === 'h1' || type === 'h2' || type === 'h3';
}

/**
 * Check if a block type is a list type.
 */
export function isListType(type: KbBlockType): boolean {
  return type === 'bulletList' || type === 'numberedList';
}
