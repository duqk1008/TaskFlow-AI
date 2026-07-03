/**
 * TaskFlow — Page Editor Component
 *
 * Block-based editor with slash menu, drag-drop reordering, blur-to-save,
 * and AI deep integration (space-key wake-up, selection toolbar, AI writing).
 */

import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { Input, Button, Dropdown, Spin, message, Tooltip, Modal, Space, Typography } from 'antd';
import {
  PlusOutlined, ThunderboltOutlined, RobotOutlined,
  SearchOutlined, UploadOutlined, FileTextOutlined,
  CopyOutlined, DownloadOutlined,
} from '@ant-design/icons';
import { ipc } from '../../../ipc';
import { useKnowledgeStore } from '../../../stores/knowledge.store';
import { BLOCK_TYPE_LABELS, getDefaultBlockContent } from '@shared/utils/knowledge-utils';
import type { KbBlockType, KbBlock, KbBlockInput } from '@shared/ipc/types';
import { TextBlock } from './blocks/TextBlock';
import { HeadingBlock } from './blocks/HeadingBlock';
import { ListBlock } from './blocks/ListBlock';
import { CodeBlock } from './blocks/CodeBlock';
import { DividerBlock } from './blocks/DividerBlock';
import { BlockQuote } from './blocks/BlockQuote';
import { DatabaseBlock } from './blocks/DatabaseBlock';
import { TodoBlock } from './blocks/TodoBlock';
import { CalloutBlock } from './blocks/CalloutBlock';
import { ToggleBlock } from './blocks/ToggleBlock';
import { ImageBlock } from './blocks/ImageBlock';
import { BookmarkBlock } from './blocks/BookmarkBlock';
import { SimpleTableBlock } from './blocks/SimpleTableBlock';
import { EditorToolbar } from './EditorToolbar';
import { AiWriteModal } from './AiWriteModal';
import { AiSearchPanel } from './AiSearchPanel';

interface PageEditorProps {
  pageId: string;
}

export function PageEditor({ pageId }: PageEditorProps) {
  const { blocks, setBlocks, updateBlockInStore } = useKnowledgeStore();
  const [pageTitle, setPageTitle] = useState('未命名页面');
  const [loading, setLoading] = useState(true);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [slashBlockId, setSlashBlockId] = useState<string | null>(null);
  const [slashPosition, setSlashPosition] = useState({ x: 0, y: 0 });

  // AI integration state
  const [showAiModal, setShowAiModal] = useState(false);
  const [showAiSearch, setShowAiSearch] = useState(false);

  // File analysis state
  const [showFileResult, setShowFileResult] = useState(false);
  const [fileResult, setFileResult] = useState('');
  const [fileAnalyzing, setFileAnalyzing] = useState(false);
  const [fileName, setFileName] = useState('');

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleLoadedRef = useRef(false);
  const editorRef = useRef<HTMLDivElement | null>(null);

  // Compute page context (all block text content concatenated)
  const pageContext = useMemo(() => {
    const parts: string[] = [];
    for (const block of blocks) {
      const c = block.content;
      if (!c) continue;
      const text = c.text || c.code || (c.items && Array.isArray(c.items) ? c.items.map((i: any) => typeof i === 'string' ? i : i?.text || '').join('\n') : '') || (c.rows && Array.isArray(c.rows) ? c.rows.flat().join(' ') : '') || (c.title ? c.title + ' ' + (c.text || '') : '');
      if (text.trim()) {
        parts.push(text.trim());
      }
    }
    return parts.join('\n\n');
  }, [blocks]);

  // Load page data and blocks
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const pageResult = await ipc.invoke('kb:getPage', pageId);
        if (!cancelled && pageResult.success && pageResult.data) {
          setPageTitle(pageResult.data.title);
          titleLoadedRef.current = true;
        }

        const blocksResult = await ipc.invoke('kb:listBlocks', pageId);
        if (!cancelled && blocksResult.success && blocksResult.data) {
          setBlocks(blocksResult.data);
        } else {
          setBlocks([]);
        }
      } catch (e: any) {
        if (!cancelled) message.error(e.message || '加载失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [pageId, setBlocks]);

  // Space key AI wake-up — only when no text is selected and in an empty block
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Space key AI wake-up: triggered when Space is pressed in an empty contenteditable
      if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const node = sel.anchorNode;
        if (!node) return;

        // Check if we're in a contentEditable block under our editor
        const editor = editorRef.current;
        if (!editor || !editor.contains(node)) return;

        // Find the contentEditable element
        let el: HTMLElement | null = node.nodeType === 1 ? node as HTMLElement : node.parentElement;
        while (el && el !== editor && !el.getAttribute('contenteditable')) {
          el = el.parentElement;
        }
        if (!el || el === editor) return;

        // Check if block is empty
        const text = el.textContent?.trim() || '';
        if (text === '') {
          e.preventDefault();
          setShowAiModal(true);
        }
      }
    };

    const editor = editorRef.current;
    if (editor) {
      editor.addEventListener('keydown', handleKeyDown);
      return () => editor.removeEventListener('keydown', handleKeyDown);
    }
  }, [blocks.length]); // Re-bind when blocks change

  // Debounced save blocks (preserves block IDs so React keys remain stable)
  const scheduleSave = useCallback(
    (updatedBlocks: KbBlock[]) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        const inputs: KbBlockInput[] = updatedBlocks
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((b) => ({
            id: b.id,
            type: b.type,
            content: b.content,
            sortOrder: b.sortOrder,
          }));
        try {
          await ipc.invoke('kb:saveBlocks', pageId, inputs);
        } catch {
          // silent save errors — blocks are also saved on blur
        }
      }, 500);
    },
    [pageId]
  );

  // Save page title
  const saveTitle = useCallback(
    async (newTitle: string) => {
      try {
        await ipc.invoke('kb:updatePage', pageId, { title: newTitle } as any);
        const store = useKnowledgeStore.getState();
        store.updatePageInStore(pageId, { title: newTitle });
      } catch {
        // silent
      }
    },
    [pageId]
  );

  // Add a new block
  const addBlock = useCallback(
    (type: KbBlockType = 'text', afterId?: string, initialContent?: Record<string, any>) => {
      const sortOrder = afterId
        ? (blocks.find((b) => b.id === afterId)?.sortOrder ?? 0) + 1
        : blocks.length;
      const newBlock: KbBlock = {
        id: `temp-${Date.now()}`,
        pageId,
        type,
        content: initialContent || getDefaultBlockContent(type),
        sortOrder,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const updated = [...blocks];
      const insertIndex = updated.findIndex((b) => b.sortOrder > sortOrder);
      if (insertIndex >= 0) {
        updated.splice(insertIndex, 0, newBlock);
      } else {
        updated.push(newBlock);
      }
      setBlocks(updated);
      scheduleSave(updated);
      return newBlock;
    },
    [blocks, pageId, setBlocks, scheduleSave]
  );

  // Update a block's content
  const updateBlock = useCallback(
    (blockId: string, content: Record<string, any>) => {
      const updated = blocks.map((b) =>
        b.id === blockId ? { ...b, content, updatedAt: new Date().toISOString() } : b
      );
      setBlocks(updated);
      scheduleSave(updated);
    },
    [blocks, setBlocks, scheduleSave]
  );

  // Change block type
  const changeBlockType = useCallback(
    (blockId: string, newType: KbBlockType) => {
      const updated = blocks.map((b) =>
        b.id === blockId
          ? { ...b, type: newType, content: getDefaultBlockContent(newType) }
          : b
      );
      setBlocks(updated);
      scheduleSave(updated);
    },
    [blocks, setBlocks, scheduleSave]
  );

  // Delete a block
  const deleteBlock = useCallback(
    (blockId: string) => {
      const updated = blocks.filter((b) => b.id !== blockId);
      setBlocks(updated);
      scheduleSave(updated);
    },
    [blocks, setBlocks, scheduleSave]
  );

  // Handle AI-generated content insertion
  const handleInsertAiContent = useCallback(
    (content: string) => {
      // Insert as a new text block after the last block, or as a new page if empty
      if (blocks.length === 0) {
        addBlock('text', undefined, { text: content });
      } else {
        const lastBlock = [...blocks].sort((a, b) => b.sortOrder - a.sortOrder)[0];
        if (lastBlock) {
          addBlock('text', lastBlock.id, { text: content });
        } else {
          addBlock('text', undefined, { text: content });
        }
      }
    },
    [blocks, addBlock]
  );

  // Handle file upload and AI analysis
  const handleFileAnalyze = useCallback(async () => {
    try {
      const filePath = await ipc.invokeRaw('app:selectFile');
      if (!filePath) {
        return; // User cancelled
      }

      setFileName(filePath.split(/[/\\]/).pop() || filePath);
      setFileAnalyzing(true);
      setShowFileResult(true);
      setFileResult('');

      const configResult = await ipc.invoke('ai:getPreferredConfig');
      const configId = configResult.success ? configResult.data?.id : undefined;

      if (!configId) {
        setFileResult('⚠️ 请先在系统设置中配置 AI 模型。');
        setFileAnalyzing(false);
        return;
      }

      const analyzeResult = await ipc.invoke('ai:kbAnalyzeFile', {
        filePath,
        action: 'summarize',
        configId,
      });

      if (analyzeResult.success && analyzeResult.data) {
        setFileResult(analyzeResult.data);
      } else {
        setFileResult(`⚠️ 分析失败: ${analyzeResult.error || '未知错误'}`);
      }
    } catch (e: any) {
      setFileResult(`⚠️ 分析出错: ${e.message || '未知错误'}`);
    } finally {
      setFileAnalyzing(false);
    }
  }, []);

  // Handle export page as Markdown
  const handleExport = useCallback(async () => {
    if (!pageId) return;
    try {
      const result = await ipc.invoke('kb:exportPage', pageId);
      if (result.success && result.data) {
        message.success(`已导出到: ${result.data}`);
      } else {
        message.error(result.error || '导出失败');
      }
    } catch (e: any) {
      message.error(e.message || '导出失败');
    }
  }, [pageId]);

  // Handle selection text replacement — persist AI-generated text into block state
  const handleReplaceSelection = useCallback(
    (newText: string) => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(newText));
        sel.removeAllRanges();

        // Find the block that contains the modified text by walking up DOM
        // to the nearest [data-block-id] element
        let el: HTMLElement | null = sel.anchorNode?.nodeType === 1
          ? sel.anchorNode as HTMLElement
          : sel.anchorNode?.parentElement || null;
        while (el && el !== editorRef.current && !el.dataset?.blockId) {
          el = el.parentElement;
        }

        if (el?.dataset?.blockId) {
          const blockId = el.dataset.blockId;
          // Read the current text from the contentEditable element inside this block
          const contentEditable = el.querySelector('[contenteditable]');
          const text = contentEditable?.textContent || newText;

          // Update the block content in Zustand state so scheduleSave persists it
          const updated = blocks.map((b) =>
            b.id === blockId
              ? { ...b, content: { ...b.content, text }, updatedAt: new Date().toISOString() }
              : b
          );
          setBlocks(updated);
          scheduleSave(updated);
        } else {
          // Fallback: save without block-level updates
          handleEditorBlur();
        }
      }
    },
    [blocks, pageId, setBlocks, scheduleSave]
  );

  // Reorder blocks via drag and drop
  const handleDragStart = (blockId: string) => {
    setDraggedBlockId(blockId);
  };

  const handleDragOver = (e: React.DragEvent, blockId: string) => {
    e.preventDefault();
    if (draggedBlockId && draggedBlockId !== blockId) {
      (e.currentTarget as HTMLElement).style.borderTop =
        '2px solid #1677ff';
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).style.borderTop = 'none';
  };

  const handleDrop = (e: React.DragEvent, targetBlockId: string) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).style.borderTop = 'none';
    if (!draggedBlockId || draggedBlockId === targetBlockId) return;

    const updated = [...blocks];
    const dragIndex = updated.findIndex((b) => b.id === draggedBlockId);
    const targetIndex = updated.findIndex((b) => b.id === targetBlockId);
    if (dragIndex < 0 || targetIndex < 0) return;

    const [removed] = updated.splice(dragIndex, 1);
    updated.splice(
      targetIndex > dragIndex ? targetIndex - 1 : targetIndex,
      0,
      removed
    );

    const reordered = updated.map((b, i) => ({
      ...b,
      sortOrder: i,
    }));
    setBlocks(reordered);

    const blockIds = reordered.map((b) => b.id);
    ipc
      .invoke('kb:reorderBlocks', pageId, blockIds)
      .then((result) => {
        if (!result.success) {
          ipc
            .invoke('kb:listBlocks', pageId)
            .then((r) => {
              if (r.success && r.data) setBlocks(r.data);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    setDraggedBlockId(null);
  };

  const handleDragEnd = () => {
    setDraggedBlockId(null);
  };

  // Slash menu handler
  const handleSlashCommand = (
    blockId: string,
    rect: DOMRect
  ) => {
    setSlashBlockId(blockId);
    setSlashPosition({ x: rect.left, y: rect.bottom + 4 });
    setShowSlashMenu(true);
  };

  const handleSlashSelect = (type: KbBlockType) => {
    if (slashBlockId) {
      changeBlockType(slashBlockId, type);
    }
    setShowSlashMenu(false);
    setSlashBlockId(null);
  };

  // Force save on blur
  const handleEditorBlur = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    const inputs: KbBlockInput[] = blocks
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((b) => ({
        id: b.id,
        type: b.type,
        content: b.content,
        sortOrder: b.sortOrder,
      }));
    ipc.invoke('kb:saveBlocks', pageId, inputs).catch(() => {});
  }, [blocks, pageId]);

  // Render a block based on its type
  const renderBlock = (block: KbBlock) => {
    const props = {
      block,
      onUpdate: updateBlock,
      onChangeType: changeBlockType,
      onDelete: deleteBlock,
      onSlashCommand: handleSlashCommand,
      isDragged: draggedBlockId === block.id,
    };

    switch (block.type) {
      case 'text':
        return <TextBlock {...props} />;
      case 'h1':
      case 'h2':
      case 'h3':
        return <HeadingBlock {...props} />;
      case 'bulletList':
      case 'numberedList':
        return <ListBlock {...props} />;
      case 'codeBlock':
        return <CodeBlock {...props} />;
      case 'divider':
        return <DividerBlock {...props} />;
      case 'blockQuote':
        return <BlockQuote {...props} />;
      case 'todo':
        return <TodoBlock {...props} />;
      case 'callout':
        return <CalloutBlock {...props} />;
      case 'toggle':
        return <ToggleBlock {...props} />;
      case 'image':
        return <ImageBlock {...props} />;
      case 'bookmark':
        return <BookmarkBlock {...props} />;
      case 'simpleTable':
        return <SimpleTableBlock {...props} />;
      default:
        return <TextBlock {...props} />;
    }
  };

  // Slash menu items
  const slashMenuItems = Object.entries(BLOCK_TYPE_LABELS)
    .filter(([key]) => key !== 'divider')
    .map(([key, { label, icon }]) => ({
      key,
      label: (
        <span style={{ fontSize: 13 }}>
          <span style={{ fontWeight: 600, marginRight: 8, color: '#1677ff' }}>
            {icon}
          </span>
          {label}
        </span>
      ),
      onClick: () => handleSlashSelect(key as KbBlockType),
    }));

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin />
      </div>
    );
  }

  // Sort blocks by sortOrder
  const sortedBlocks = [...blocks].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div
      ref={editorRef}
      style={{ maxWidth: 720, margin: '0 auto' }}
      onBlur={handleEditorBlur}
      tabIndex={-1}
    >
      {/* Editor Toolbar (formatting + AI) */}
      <EditorToolbar
        containerRef={editorRef}
        onReplaceText={handleReplaceSelection}
      />

      {/* Page title */}
      <div style={{ marginBottom: 24 }}>
        <Input
          variant="borderless"
          value={pageTitle}
          onChange={(e) => setPageTitle(e.target.value)}
          onBlur={(e) => {
            if (e.target.value.trim() && e.target.value !== pageTitle) {
              saveTitle(e.target.value.trim());
            }
          }}
          onPressEnter={(e: any) => {
            (e.target as HTMLInputElement).blur();
          }}
          style={{
            fontSize: 28,
            fontWeight: 700,
            padding: '4px 0',
            color: 'var(--text-primary, #1f1f1f)',
          }}
          placeholder="页面标题"
        />
      </div>

      {/* AI Toolbar */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 16,
          padding: '8px 12px',
          background: 'var(--bg-card, #fff)',
          borderRadius: 8,
          border: '1px solid var(--border-color, rgba(0,0,0,0.06))',
        }}
      >
        <Tooltip title="AI 写作助手 — 撰写、头脑风暴、续写、翻译等">
          <Button
            size="small"
            icon={<ThunderboltOutlined />}
            onClick={() => setShowAiModal(true)}
            style={{ fontSize: 12, borderRadius: 6 }}
          >
            AI 写作
          </Button>
        </Tooltip>
        <Tooltip title="AI 深度搜索 — 在知识库中进行语义检索">
          <Button
            size="small"
            icon={<SearchOutlined />}
            onClick={() => setShowAiSearch(!showAiSearch)}
            style={{ fontSize: 12, borderRadius: 6 }}
            type={showAiSearch ? 'primary' : 'default'}
          >
            AI 搜索
          </Button>
        </Tooltip>
        <Tooltip title="上传文件分析 — 支持文本/Excel/代码文件，AI 自动总结要点">
          <Button
            size="small"
            icon={<UploadOutlined />}
            onClick={handleFileAnalyze}
            loading={fileAnalyzing}
            style={{ fontSize: 12, borderRadius: 6 }}
          >
            分析文件
          </Button>
        </Tooltip>
        <Tooltip title="导出为 Markdown 文件">
          <Button
            size="small"
            icon={<DownloadOutlined />}
            onClick={handleExport}
            style={{ fontSize: 12, borderRadius: 6 }}
          >
            导出
          </Button>
        </Tooltip>
        <div style={{ flex: 1 }} />
        <Tooltip title="在空块中按空格键可快速唤醒 AI 写作">
          <span style={{ fontSize: 11, color: '#bfbfbf', lineHeight: '24px' }}>
            <RobotOutlined style={{ marginRight: 4 }} />
            空格键唤醒 AI
          </span>
        </Tooltip>
      </div>

      {/* AI Deep Search Panel */}
      {showAiSearch && (
        <div
          style={{
            marginBottom: 16,
            padding: '12px 16px',
            background: 'var(--bg-card, #fff)',
            borderRadius: 8,
            border: '1px solid #1677ff20',
          }}
        >
          <AiSearchPanel />
        </div>
      )}

      {/* Blocks */}
      <div>
        {sortedBlocks.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: 40,
              color: '#bfbfbf',
              cursor: 'pointer',
              borderRadius: 8,
              border: '1px dashed #d9d9d9',
            }}
            onClick={() => addBlock('text')}
          >
            <PlusOutlined style={{ fontSize: 18, marginRight: 8 }} />
            点击或按 / 添加内容块，按空格键唤醒 AI
          </div>
        )}

        {sortedBlocks.map((block) => (
          <div
            key={block.id}
            data-block-id={block.id}
            draggable
            onDragStart={() => handleDragStart(block.id)}
            onDragOver={(e) => handleDragOver(e, block.id)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, block.id)}
            onDragEnd={handleDragEnd}
            style={{
              position: 'relative',
              padding: '4px 0',
              opacity: draggedBlockId === block.id ? 0.4 : 1,
              transition: 'opacity 0.15s',
              borderTop: '2px solid transparent',
            }}
          >
            {/* Block type indicator / drag handle */}
            <div
              style={{
                position: 'absolute',
                left: -32,
                top: 8,
                fontSize: 10,
                color: '#d9d9d9',
                cursor: 'grab',
                userSelect: 'none',
                padding: '2px 4px',
                borderRadius: 4,
                opacity: 0,
                transition: 'opacity 0.15s',
              }}
              className="block-drag-handle"
              onMouseEnter={(e) => {
                const parent = e.currentTarget.parentElement;
                if (parent) {
                  const handle = parent.querySelector('.block-drag-handle') as HTMLElement;
                  if (handle) handle.style.opacity = '1';
                }
              }}
            >
              ⋮⋮
            </div>

            {renderBlock(block)}
          </div>
        ))}

        {/* Add block button at bottom */}
        <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
          <Button
            type="text"
            icon={<PlusOutlined />}
            onClick={() => addBlock('text')}
            style={{ color: '#bfbfbf', fontSize: 13 }}
          >
            添加内容块
          </Button>
          <Button
            type="text"
            icon={<ThunderboltOutlined />}
            onClick={() => setShowAiModal(true)}
            style={{ color: '#1677ff', fontSize: 13 }}
          >
            AI 写作
          </Button>
        </div>
      </div>

      {/* Slash menu dropdown */}
      <Dropdown
        menu={{ items: slashMenuItems }}
        open={showSlashMenu}
        onOpenChange={setShowSlashMenu}
        trigger={['click']}
      >
        <div
          style={{
            position: 'fixed',
            left: slashPosition.x,
            top: slashPosition.y,
            width: 1,
            height: 1,
          }}
        />
      </Dropdown>

      {/* AI Write Modal */}
      <AiWriteModal
        open={showAiModal}
        onClose={() => setShowAiModal(false)}
        onInsert={handleInsertAiContent}
        pageContext={pageContext}
      />

      {/* File Analysis Result Modal */}
      <Modal
        title={
          <Space>
            <FileTextOutlined style={{ color: '#1677ff' }} />
            <span>文件分析：{fileName}</span>
          </Space>
        }
        open={showFileResult}
        onCancel={() => setShowFileResult(false)}
        width={680}
        footer={
          <Space>
            <Button
              icon={<CopyOutlined />}
              onClick={() => {
                navigator.clipboard.writeText(fileResult).then(() => {
                  message.success('已复制到剪贴板');
                }).catch(() => {});
              }}
            >
              复制结果
            </Button>
            <Button onClick={() => setShowFileResult(false)}>关闭</Button>
          </Space>
        }
      >
        {fileAnalyzing ? (
          <div style={{ textAlign: 'center', padding: 32 }}>
            <RobotOutlined style={{ fontSize: 28, color: '#1677ff', marginBottom: 10 }} spin />
            <div style={{ fontSize: 14, color: '#8c8c8c' }}>AI 正在分析文件...</div>
          </div>
        ) : (
          <div
            style={{
              background: '#f6f8fa',
              borderRadius: 8,
              padding: 16,
              maxHeight: 450,
              overflow: 'auto',
              fontSize: 14,
              lineHeight: 1.7,
              color: '#1f1f1f',
              border: '1px solid #e8e8e8',
              whiteSpace: 'pre-wrap',
            }}
            dangerouslySetInnerHTML={{
              __html: fileResult
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/## (.*)/g, '<h3 style="margin:12px 0 6px;font-size:15px">$1</h3>')
                .replace(/- (.*)/g, '<div style="margin:2px 0 2px 12px">• $1</div>')
                .replace(/\n/g, '<br/>'),
            }}
          />
        )}
      </Modal>
    </div>
  );
}
