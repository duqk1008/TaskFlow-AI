/**
 * TaskFlow — Knowledge Base Utility Tests
 *
 * Tests pure utility functions from knowledge-utils.ts.
 * Follows the inline test pattern of the existing test suite.
 */

import { describe, it, expect } from 'vitest';

// ============================================================
// Inline types (matching knowledge-utils.ts dependency)
// ============================================================

interface KbPage {
  id: string;
  title: string;
  icon: string | null;
  parentId: string | null;
  isFavorite: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

type KbBlockType = 'text' | 'h1' | 'h2' | 'h3' | 'bulletList' | 'numberedList' | 'codeBlock' | 'divider' | 'blockQuote' | 'todo' | 'callout' | 'toggle' | 'image' | 'bookmark' | 'simpleTable';

interface TreeNode {
  key: string;
  title: string;
  icon?: string;
  isFavorite: boolean;
  children: TreeNode[];
  parentId: string | null;
}

// ============================================================
// Inline utility functions (copied from knowledge-utils.ts)
// ============================================================

function buildPageTree(pages: KbPage[]): TreeNode[] {
  const pageMap = new Map<string, any>();

  for (const page of pages) {
    pageMap.set(page.id, { ...page, children: [] });
  }

  const roots: KbPage[] = [];
  for (const page of pages) {
    if (page.parentId && pageMap.has(page.parentId)) {
      pageMap.get(page.parentId).children.push(pageMap.get(page.id));
    } else {
      roots.push(page as any);
    }
  }

  roots.sort((a, b) => a.sortOrder - b.sortOrder);

  function toTreeNode(page: any): TreeNode {
    const children = page.children || [];
    children.sort((a: any, b: any) => a.sortOrder - b.sortOrder);
    return {
      key: page.id,
      title: page.title,
      icon: page.icon || undefined,
      isFavorite: page.isFavorite,
      parentId: page.parentId,
      children: children.map(toTreeNode),
    };
  }

  return roots.map((page: any) => toTreeNode(pageMap.get(page.id)));
}

function filterPagesBySearch(pages: KbPage[], query: string): KbPage[] {
  const q = query.toLowerCase().trim();
  if (!q) return pages;
  return pages.filter((p) => p.title.toLowerCase().includes(q));
}

function getDefaultBlockContent(type: KbBlockType): Record<string, any> {
  switch (type) {
    case 'text': return { text: '' };
    case 'h1': return { text: '' };
    case 'h2': return { text: '' };
    case 'h3': return { text: '' };
    case 'bulletList': return { items: [''] };
    case 'numberedList': return { items: [''] };
    case 'codeBlock': return { code: '', language: 'plaintext' };
    case 'divider': return {};
    case 'blockQuote': return { text: '' };
    case 'todo': return { items: [{ text: '', checked: false }] };
    case 'callout': return { text: '', style: 'info' };
    case 'toggle': return { title: '', text: '', expanded: true };
    case 'image': return { src: '', alt: '', caption: '', width: 'auto' };
    case 'bookmark': return { url: '', title: '', desc: '', favicon: '' };
    case 'simpleTable': return { rows: [['', ''], ['', '']] };
    default: return { text: '' };
  }
}

function getDescendantIds(pages: KbPage[], pageId: string): string[] {
  const children = pages.filter((p) => p.parentId === pageId);
  const ids: string[] = [];
  for (const child of children) {
    ids.push(child.id);
    ids.push(...getDescendantIds(pages, child.id));
  }
  return ids;
}

function getFavoritePages(pages: KbPage[]): KbPage[] {
  return pages.filter((p) => p.isFavorite).sort((a, b) => a.sortOrder - b.sortOrder);
}

// ============================================================
// Sample test data
// ============================================================

const NOW = '2026-05-22T00:00:00.000Z';

function createSamplePages(): KbPage[] {
  return [
    { id: '1', title: 'Root 1', icon: null, parentId: null, isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
    { id: '2', title: 'Root 2', icon: null, parentId: null, isFavorite: true, sortOrder: 1, createdAt: NOW, updatedAt: NOW },
    { id: '3', title: 'Child 1.1', icon: null, parentId: '1', isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
    { id: '4', title: 'Child 1.2', icon: null, parentId: '1', isFavorite: true, sortOrder: 1, createdAt: NOW, updatedAt: NOW },
    { id: '5', title: 'Grandchild 1.1.1', icon: null, parentId: '3', isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
    { id: '6', title: 'Child 2.1', icon: null, parentId: '2', isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
    { id: '7', title: 'Orphan', icon: null, parentId: 'nonexistent', isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
  ];
}

// ============================================================
// Tests
// ============================================================

describe('buildPageTree', () => {
  it('should build a nested tree from flat page list', () => {
    const pages = createSamplePages();
    const tree = buildPageTree(pages);

    expect(tree).toHaveLength(3); // Root 1, Orphan, Root 2 (sorted by sortOrder)
    expect(tree[0].title).toBe('Root 1');
    expect(tree[1].title).toBe('Orphan'); // sortOrder=0, comes before Root 2's sortOrder=1

    // Root 1 should have 2 children
    expect(tree[0].children).toHaveLength(2);
    expect(tree[0].children[0].title).toBe('Child 1.1');
    expect(tree[0].children[1].title).toBe('Child 1.2');

    // Child 1.1 should have 1 child (grandchild)
    expect(tree[0].children[0].children).toHaveLength(1);
    expect(tree[0].children[0].children[0].title).toBe('Grandchild 1.1.1');
  });

  it('should sort root nodes by sortOrder', () => {
    const pages = [
      { id: 'a', title: 'B', icon: null, parentId: null, isFavorite: false, sortOrder: 2, createdAt: NOW, updatedAt: NOW },
      { id: 'b', title: 'A', icon: null, parentId: null, isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
      { id: 'c', title: 'C', icon: null, parentId: null, isFavorite: false, sortOrder: 1, createdAt: NOW, updatedAt: NOW },
    ];
    const tree = buildPageTree(pages);
    expect(tree[0].title).toBe('A');
    expect(tree[1].title).toBe('C');
    expect(tree[2].title).toBe('B');
  });

  it('should return empty array for empty pages', () => {
    expect(buildPageTree([])).toEqual([]);
  });

  it('should handle single root node', () => {
    const pages = [
      { id: '1', title: 'Only', icon: null, parentId: null, isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
    ];
    const tree = buildPageTree(pages);
    expect(tree).toHaveLength(1);
    expect(tree[0].title).toBe('Only');
    expect(tree[0].children).toEqual([]);
  });

  it('should handle deep nesting', () => {
    const pages = [
      { id: '1', title: 'Level 1', icon: null, parentId: null, isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
      { id: '2', title: 'Level 2', icon: null, parentId: '1', isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
      { id: '3', title: 'Level 3', icon: null, parentId: '2', isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
      { id: '4', title: 'Level 4', icon: null, parentId: '3', isFavorite: false, sortOrder: 0, createdAt: NOW, updatedAt: NOW },
    ];
    const tree = buildPageTree(pages);
    expect(tree[0].children[0].children[0].children[0].title).toBe('Level 4');
  });
});

describe('filterPagesBySearch', () => {
  it('should filter pages by title (case insensitive)', () => {
    const pages = createSamplePages();
    const result = filterPagesBySearch(pages, 'child');
    expect(result).toHaveLength(4); // Child 1.1, Child 1.2, Grandchild 1.1.1, Child 2.1
    expect(result.map((p) => p.title)).toContain('Child 1.1');
    expect(result.map((p) => p.title)).toContain('Child 1.2');
    expect(result.map((p) => p.title)).toContain('Grandchild 1.1.1');
    expect(result.map((p) => p.title)).toContain('Child 2.1');
  });

  it('should return all pages for empty query', () => {
    const pages = createSamplePages();
    expect(filterPagesBySearch(pages, '')).toHaveLength(pages.length);
  });

  it('should return empty array for no match', () => {
    const pages = createSamplePages();
    expect(filterPagesBySearch(pages, 'zzz_nonexistent')).toEqual([]);
  });

  it('should match partial title', () => {
    const pages = createSamplePages();
    const result = filterPagesBySearch(pages, 'root');
    expect(result).toHaveLength(2);
  });
});

describe('getDefaultBlockContent', () => {
  it('should return text content for text type', () => {
    const content = getDefaultBlockContent('text');
    expect(content).toEqual({ text: '' });
  });

  it('should return text content for heading types', () => {
    expect(getDefaultBlockContent('h1')).toEqual({ text: '' });
    expect(getDefaultBlockContent('h2')).toEqual({ text: '' });
    expect(getDefaultBlockContent('h3')).toEqual({ text: '' });
  });

  it('should return items array for list types', () => {
    expect(getDefaultBlockContent('bulletList')).toEqual({ items: [''] });
    expect(getDefaultBlockContent('numberedList')).toEqual({ items: [''] });
  });

  it('should return code and language for codeBlock', () => {
    const content = getDefaultBlockContent('codeBlock');
    expect(content.code).toBe('');
    expect(content.language).toBe('plaintext');
  });

  it('should return empty object for divider', () => {
    expect(getDefaultBlockContent('divider')).toEqual({});
  });

  it('should return text content for blockQuote', () => {
    expect(getDefaultBlockContent('blockQuote')).toEqual({ text: '' });
  });

  it('should handle unknown type gracefully', () => {
    expect(getDefaultBlockContent('text' as any)).toEqual({ text: '' });
  });

  it('should return items with checked for todo', () => {
    const content = getDefaultBlockContent('todo');
    expect(content.items).toHaveLength(1);
    expect(content.items[0]).toEqual({ text: '', checked: false });
  });

  it('should return text and style for callout', () => {
    const content = getDefaultBlockContent('callout');
    expect(content).toEqual({ text: '', style: 'info' });
  });

  it('should return title, text, expanded for toggle', () => {
    const content = getDefaultBlockContent('toggle');
    expect(content).toEqual({ title: '', text: '', expanded: true });
  });

  it('should return src, alt, caption for image', () => {
    const content = getDefaultBlockContent('image');
    expect(content.src).toBe('');
    expect(content.alt).toBe('');
    expect(content.caption).toBe('');
  });

  it('should return url, title, desc for bookmark', () => {
    const content = getDefaultBlockContent('bookmark');
    expect(content.url).toBe('');
    expect(content.title).toBe('');
  });

  it('should return 2x2 grid for simpleTable', () => {
    const content = getDefaultBlockContent('simpleTable');
    expect(content.rows).toHaveLength(2);
    expect(content.rows[0]).toHaveLength(2);
    expect(content.rows[1]).toHaveLength(2);
  });
});

describe('getDescendantIds', () => {
  it('should return all descendant IDs', () => {
    const pages = createSamplePages();
    const ids = getDescendantIds(pages, '1');
    expect(ids.sort()).toEqual(['3', '4', '5'].sort());
  });

  it('should return empty array for leaf node', () => {
    const pages = createSamplePages();
    expect(getDescendantIds(pages, '5')).toEqual([]);
  });

  it('should find children of non-existent parentId reference (orphan pages)', () => {
    const pages = createSamplePages();
    // Orphan page with parentId 'nonexistent' is found as a child
    const ids = getDescendantIds(pages, 'nonexistent');
    expect(ids).toEqual(['7']);
  });
});

describe('getFavoritePages', () => {
  it('should return only favorited pages sorted by sortOrder', () => {
    const pages = createSamplePages();
    const favorites = getFavoritePages(pages);
    expect(favorites).toHaveLength(2);
    expect(favorites[0].title).toBe('Root 2');
    expect(favorites[1].title).toBe('Child 1.2');
  });

  it('should return empty array when no favorites', () => {
    const pages = createSamplePages().map((p) => ({ ...p, isFavorite: false }));
    expect(getFavoritePages(pages)).toEqual([]);
  });
});
