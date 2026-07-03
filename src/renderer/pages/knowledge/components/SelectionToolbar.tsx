/**
 * TaskFlow — Selection Toolbar Component
 *
 * Floating toolbar that appears when text is selected in the editor.
 * Provides AI actions: Explain, Summarize, Translate, Q&A, Grammar Fix, Tone Change.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { Space, Button, Tooltip, Spin, Modal, Typography, message, Input } from 'antd';
import {
  ThunderboltOutlined, CompressOutlined, TranslationOutlined,
  QuestionCircleOutlined, EditOutlined, SoundOutlined,
  CopyOutlined, CloseOutlined, BulbOutlined,
} from '@ant-design/icons';
import { ipc } from '../../../ipc';

const { Text, Paragraph } = Typography;

interface SelectionToolbarProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** Called when AI result should replace selected text */
  onReplaceText?: (newText: string) => void;
}

type AiAction = 'explain' | 'summarize' | 'translate' | 'grammar' | 'tone' | 'qa';

const ACTION_CONFIG: Record<AiAction, { label: string; icon: React.ReactNode; tooltip: string; apiAction: 'explain' | 'summarize' | 'translate' | 'grammar' | 'tone' | 'qa' }> = {
  explain: { label: '解释', icon: <BulbOutlined />, tooltip: '解释选中的内容', apiAction: 'explain' },
  summarize: { label: '概括', icon: <CompressOutlined />, tooltip: '总结选中内容的要点', apiAction: 'summarize' },
  translate: { label: '翻译', icon: <TranslationOutlined />, tooltip: '翻译选中的内容', apiAction: 'translate' },
  grammar: { label: '语法', icon: <EditOutlined />, tooltip: '修正语法和拼写错误', apiAction: 'grammar' },
  tone: { label: '语气', icon: <SoundOutlined />, tooltip: '变更文本语气', apiAction: 'tone' },
  qa: { label: '问AI', icon: <QuestionCircleOutlined />, tooltip: '针对选中内容向AI提问', apiAction: 'qa' },
};

export function SelectionToolbar({ containerRef, onReplaceText }: SelectionToolbarProps) {
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [selectedText, setSelectedText] = useState('');
  const [loading, setLoading] = useState<AiAction | null>(null);

  // Result modal state
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [resultTitle, setResultTitle] = useState('');
  const [resultContent, setResultContent] = useState('');
  const [resultAction, setResultAction] = useState<AiAction | null>(null);

  // Q&A input state
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaInputOpen, setQaInputOpen] = useState(false);

  const toolbarRef = useRef<HTMLDivElement>(null);

  // Track selection and position toolbar
  const updateSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      // Don't hide immediately if Q&A input is open
      if (!qaInputOpen) {
        setVisible(false);
      }
      return;
    }

    const text = sel.toString().trim();
    if (!text || text.length < 2) {
      if (!qaInputOpen) setVisible(false);
      return;
    }

    const container = containerRef.current;
    if (container && container.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      // Position above the selection, centered
      setPosition({
        x: Math.max(rect.left + rect.width / 2, 180),
        y: Math.max(rect.top - 8, 12),
      });
      setSelectedText(text);
      setVisible(true);
    } else if (!qaInputOpen) {
      setVisible(false);
    }
  }, [containerRef, qaInputOpen]);

  useEffect(() => {
    document.addEventListener('mouseup', updateSelection);
    document.addEventListener('keyup', updateSelection);
    return () => {
      document.removeEventListener('mouseup', updateSelection);
      document.removeEventListener('keyup', updateSelection);
    };
  }, [updateSelection]);

  // Hide toolbar on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setTimeout(() => {
          const sel = window.getSelection();
          if (!sel || sel.isCollapsed) {
            setVisible(false);
            setQaInputOpen(false);
          }
        }, 150);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Execute AI action
  const handleAction = useCallback(
    async (action: AiAction, extraQuestion?: string) => {
      if (!selectedText) return;
      setLoading(action);

      try {
        const configResult = await ipc.invoke('ai:getPreferredConfig');
        const configId = configResult.success ? configResult.data?.id : undefined;

        // Use dedicated kb AI channels
        if (action === 'translate') {
          const result = await ipc.invoke('ai:kbAnalyze', {
            text: selectedText,
            action: 'translate',
            language: '中文',
            configId,
          });
          if (result.success && result.data) {
            showResult(action, result.data);
          } else {
            message.error(result.error || 'AI 响应失败');
          }
        } else if (action === 'qa') {
          const question = extraQuestion || qaQuestion;
          if (!question) {
            setQaInputOpen(true);
            setLoading(null);
            return;
          }
          const result = await ipc.invoke('ai:kbAnalyze', {
            text: selectedText,
            action: 'qa',
            question,
            configId,
          });
          if (result.success && result.data) {
            showResult(action, result.data);
            setQaQuestion('');
            setQaInputOpen(false);
          } else {
            message.error(result.error || 'AI 响应失败');
          }
        } else {
          const result = await ipc.invoke('ai:kbAnalyze', {
            text: selectedText,
            action: action === 'summarize' ? 'summarize' : action,
            configId,
          });
          if (result.success && result.data) {
            showResult(action, result.data);
          } else {
            message.error(result.error || 'AI 响应失败');
          }
        }
      } catch (e: any) {
        message.error(e.message || 'AI 调用失败');
      } finally {
        setLoading(null);
      }
    },
    [selectedText, qaQuestion]
  );

  const showResult = (action: AiAction, content: string) => {
    setResultAction(action);
    setResultTitle(ACTION_CONFIG[action].label + '结果');
    setResultContent(content);
    setResultModalOpen(true);
    setVisible(false);
  };

  // Replace selected text with AI result
  const handleReplaceText = () => {
    if (onReplaceText && resultContent) {
      onReplaceText(resultContent);
    } else {
      // Fallback: standalone use (not inside PageEditor) — modify DOM directly
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(resultContent));
        sel.removeAllRanges();

        // Attempt to persist: find parent block and update via window event
        // so the page editor's blur handler can catch it
        const inputEvent = new Event('input', { bubbles: true, cancelable: true });
        const target = sel.anchorNode?.parentElement;
        target?.dispatchEvent(inputEvent);
      }
    }
    setResultModalOpen(false);
    message.success('已替换');
  };

  const handleCopyResult = () => {
    navigator.clipboard.writeText(resultContent).then(() => {
      message.success('已复制到剪贴板');
    }).catch(() => {
      message.error('复制失败');
    });
  };

  if (!visible && !qaInputOpen) return null;

  return (
    <>
      {/* Floating toolbar */}
      {visible && (
        <div
          ref={toolbarRef}
          style={{
            position: 'fixed',
            left: position.x,
            top: position.y,
            transform: 'translate(-50%, -100%)',
            zIndex: 1050,
            background: '#fff',
            borderRadius: 10,
            boxShadow: '0 6px 24px rgba(0,0,0,0.14), 0 2px 8px rgba(0,0,0,0.08)',
            border: '1px solid #e8e8e8',
            padding: '5px 8px',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Text
            type="secondary"
            style={{ fontSize: 11, marginRight: 4, fontWeight: 500, userSelect: 'none' }}
          >
            AI
          </Text>
          <div style={{ width: 1, height: 16, background: '#e8e8e8', margin: '0 2px' }} />

          {(Object.entries(ACTION_CONFIG) as [AiAction, typeof ACTION_CONFIG[AiAction]][]).map(([key, cfg]) => (
            <Tooltip key={key} title={cfg.tooltip}>
              <Button
                type="text"
                size="small"
                icon={loading === key ? <Spin size="small" /> : cfg.icon}
                onClick={() => handleAction(key)}
                disabled={!!loading}
                style={{ fontSize: 12, height: 28, padding: '0 8px' }}
              >
                {cfg.label}
              </Button>
            </Tooltip>
          ))}

          <div style={{ width: 1, height: 16, background: '#e8e8e8', margin: '0 2px' }} />
          <Tooltip title="关闭">
            <Button
              type="text"
              size="small"
              icon={<CloseOutlined />}
              onClick={() => { setVisible(false); setQaInputOpen(false); }}
              style={{ fontSize: 12, height: 28, width: 28, padding: 0, color: '#bfbfbf' }}
            />
          </Tooltip>
        </div>
      )}

      {/* Q&A input */}
      {qaInputOpen && (
        <div
          style={{
            position: 'fixed',
            left: Math.max(position.x - 120, 20),
            top: Math.max(position.y - 52, 8),
            zIndex: 1055,
            background: '#fff',
            borderRadius: 10,
            boxShadow: '0 6px 24px rgba(0,0,0,0.14)',
            border: '1px solid #1677ff',
            padding: 10,
            width: 280,
          }}
        >
          <Input.TextArea
            autoFocus
            placeholder="向AI提问关于选中的内容..."
            value={qaQuestion}
            onChange={(e) => setQaQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleAction('qa');
              }
              if (e.key === 'Escape') {
                setQaInputOpen(false);
                setQaQuestion('');
              }
            }}
            rows={2}
            style={{ marginBottom: 6, fontSize: 13 }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
            <Button size="small" onClick={() => { setQaInputOpen(false); setQaQuestion(''); }}>
              取消
            </Button>
            <Button
              type="primary"
              size="small"
              loading={loading === 'qa'}
              onClick={() => handleAction('qa')}
            >
              提问
            </Button>
          </div>
        </div>
      )}

      {/* Result modal */}
      <Modal
        title={
          <Space>
            <ThunderboltOutlined style={{ color: '#1677ff' }} />
            {resultTitle}
          </Space>
        }
        open={resultModalOpen}
        onCancel={() => setResultModalOpen(false)}
        width={600}
        footer={
          <Space>
            <Button icon={<CopyOutlined />} onClick={handleCopyResult}>
              复制
            </Button>
            {resultAction && ['grammar', 'tone', 'translate'].includes(resultAction) && (
              <Button type="primary" icon={<EditOutlined />} onClick={handleReplaceText}>
                替换原文
              </Button>
            )}
            <Button onClick={() => setResultModalOpen(false)}>关闭</Button>
          </Space>
        }
      >
        <div
          style={{
            background: '#f6f8fa',
            borderRadius: 8,
            padding: 16,
            maxHeight: 400,
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            fontSize: 14,
            lineHeight: 1.7,
            color: '#1f1f1f',
          }}
        >
          {resultContent}
        </div>
      </Modal>
    </>
  );
}
