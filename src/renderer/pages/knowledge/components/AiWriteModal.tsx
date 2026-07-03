/**
 * TaskFlow — AI Write Modal Component
 *
 * Full-featured AI writing assistant for the knowledge base.
 * Supports: write article, brainstorm, continue writing, summarize,
 * translate, grammar fix, tone change.
 */

import { useState, useCallback, useEffect } from 'react';
import { Modal, Input, Button, Space, message, Typography, Segmented, Select } from 'antd';
import {
  ThunderboltOutlined, RobotOutlined, CopyOutlined,
  EditOutlined, BulbOutlined, TranslationOutlined,
  CompressOutlined, SoundOutlined, RightCircleOutlined,
} from '@ant-design/icons';
import { ipc } from '../../../ipc';

const { TextArea } = Input;
const { Text, Paragraph } = Typography;

type WriteAction = 'write' | 'brainstorm' | 'continue' | 'summarize' | 'translate' | 'grammar' | 'tone';

interface ActionConfig {
  label: string;
  icon: React.ReactNode;
  placeholder: string;
  needsContext: boolean;
  showLanguage?: boolean;
  showTone?: boolean;
}

const ACTIONS: Record<WriteAction, ActionConfig> = {
  write: {
    label: '撰写',
    icon: <EditOutlined />,
    placeholder: '描述你想要写的内容，例如："写一篇关于数字化转型的文章"...',
    needsContext: false,
  },
  brainstorm: {
    label: '头脑风暴',
    icon: <BulbOutlined />,
    placeholder: '输入头脑风暴的主题，例如："如何提升团队协作效率"...',
    needsContext: false,
  },
  continue: {
    label: '续写',
    icon: <RightCircleOutlined />,
    placeholder: '描述续写方向，或留空自动续写...',
    needsContext: true,
  },
  summarize: {
    label: '页面概括',
    icon: <CompressOutlined />,
    placeholder: '可选：指定概括的侧重点...',
    needsContext: true,
  },
  translate: {
    label: '翻译',
    icon: <TranslationOutlined />,
    placeholder: '可选：翻译指令...',
    needsContext: true,
    showLanguage: true,
  },
  grammar: {
    label: '语法修正',
    icon: <EditOutlined />,
    placeholder: '可选：附加指令...',
    needsContext: true,
  },
  tone: {
    label: '变更语气',
    icon: <SoundOutlined />,
    placeholder: '描述想变更的语气...',
    needsContext: true,
    showTone: true,
  },
};

const TONE_OPTIONS = [
  { label: '专业正式', value: '专业正式' },
  { label: '轻松友好', value: '轻松友好' },
  { label: '学术严谨', value: '学术严谨' },
  { label: '简洁直接', value: '简洁直接' },
  { label: '鼓舞人心', value: '鼓舞人心' },
  { label: '客观中立', value: '客观中立' },
];

const LANGUAGE_OPTIONS = [
  { label: '英文', value: '英文' },
  { label: '中文', value: '中文' },
  { label: '日文', value: '日文' },
  { label: '韩文', value: '韩文' },
];

interface AiWriteModalProps {
  open: boolean;
  onClose: () => void;
  onInsert: (content: string) => void;
  /** Current page content for context-aware operations */
  pageContext?: string;
}

export function AiWriteModal({ open, onClose, onInsert, pageContext }: AiWriteModalProps) {
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState<WriteAction>('write');
  const [language, setLanguage] = useState('英文');
  const [tone, setTone] = useState('专业正式');

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setPrompt('');
      setResult('');
      setLoading(false);
      setAction('write');
    }
  }, [open]);

  const actionConfig = ACTIONS[action];

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() && actionConfig.needsContext && !pageContext) {
      message.warning(action === 'continue' ? '请先有页面内容才能续写' : '请输入提示词');
      return;
    }
    if (!prompt.trim() && !actionConfig.needsContext) {
      message.warning('请输入提示词');
      return;
    }

    setLoading(true);
    setResult('');

    try {
      const configResult = await ipc.invoke('ai:getPreferredConfig');
      const configId = configResult.success ? configResult.data?.id : undefined;

      if (!configId) {
        message.error('请先在系统设置中配置 AI 模型');
        setLoading(false);
        return;
      }

      // Use dedicated kb write channel
      const result = await ipc.invoke('ai:kbWrite', {
        prompt: prompt.trim(),
        context: actionConfig.needsContext ? pageContext || '' : undefined,
        action: action === 'continue' ? 'continue'
          : action === 'summarize' ? 'summarize'
          : action === 'translate' ? 'translate'
          : action === 'grammar' ? 'grammar'
          : action === 'tone' ? 'tone'
          : action === 'brainstorm' ? 'brainstorm'
          : 'write',
        tone: action === 'tone' ? tone : undefined,
        language: action === 'translate' ? language : undefined,
        configId,
      });

      if (result.success && result.data) {
        setResult(result.data);
      } else {
        message.error(result.error || 'AI 响应失败');
      }
    } catch (e: any) {
      message.error(e.message || 'AI 调用失败');
    } finally {
      setLoading(false);
    }
  }, [prompt, action, language, tone, pageContext, actionConfig.needsContext]);

  const handleInsert = () => {
    if (result.trim()) {
      onInsert(result.trim());
      onClose();
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(result).then(() => {
      message.success('已复制到剪贴板');
    }).catch(() => {
      message.error('复制失败');
    });
  };

  const handleClose = () => {
    onClose();
  };

  // Auto-generate context in continue mode with no prompt
  const canGenerate = action === 'continue'
    ? !!pageContext
    : !!prompt.trim();

  return (
    <Modal
      title={
        <Space>
          <RobotOutlined style={{ color: '#1677ff', fontSize: 16 }} />
          <span>AI 写作助手</span>
        </Space>
      }
      open={open}
      onCancel={handleClose}
      width={680}
      footer={
        result ? (
          <Space>
            <Button onClick={handleClose}>取消</Button>
            <Button onClick={() => { setResult(''); }}>
              重新生成
            </Button>
            <Button icon={<CopyOutlined />} onClick={handleCopy}>
              复制
            </Button>
            <Button type="primary" icon={<EditOutlined />} onClick={handleInsert}>
              插入到文档
            </Button>
          </Space>
        ) : (
          <Space>
            <Button onClick={handleClose}>取消</Button>
            <Button type="primary" loading={loading} disabled={!canGenerate} onClick={handleGenerate}>
              <ThunderboltOutlined /> 生成
            </Button>
          </Space>
        )
      }
    >
      {/* Action selector */}
      <div style={{ marginBottom: 16 }}>
        <Text type="secondary" style={{ fontSize: 12, marginBottom: 6, display: 'block' }}>
          选择能力
        </Text>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(Object.entries(ACTIONS) as [WriteAction, ActionConfig][]).map(([key, cfg]) => (
            <Button
              key={key}
              size="small"
              type={action === key ? 'primary' : 'default'}
              icon={cfg.icon}
              onClick={() => { setAction(key); setResult(''); }}
              style={{ fontSize: 12, borderRadius: 6 }}
            >
              {cfg.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Language selector (for translate) */}
      {actionConfig.showLanguage && (
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary" style={{ fontSize: 12, marginRight: 8 }}>目标语言：</Text>
          <Select
            size="small"
            value={language}
            onChange={setLanguage}
            options={LANGUAGE_OPTIONS}
            style={{ width: 100 }}
          />
        </div>
      )}

      {/* Tone selector (for tone change) */}
      {actionConfig.showTone && (
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary" style={{ fontSize: 12, marginRight: 8 }}>目标语气：</Text>
          <Select
            size="small"
            value={tone}
            onChange={setTone}
            options={TONE_OPTIONS}
            style={{ width: 130 }}
          />
        </div>
      )}

      {/* Context indicator */}
      {actionConfig.needsContext && (
        <div
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            background: '#fff7e6',
            borderRadius: 6,
            fontSize: 12,
            color: '#ad6800',
          }}
        >
          <BulbOutlined style={{ marginRight: 6 }} />
          {pageContext
            ? `将基于当前页面内容（${pageContext.length} 字符）进行${actionConfig.label}`
            : `需要页面内容才能进行${actionConfig.label}`}
        </div>
      )}

      {/* Prompt input */}
      <div style={{ marginBottom: 16 }}>
        <TextArea
          autoFocus
          placeholder={actionConfig.placeholder}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          disabled={loading}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              handleGenerate();
            }
          }}
        />
        <Text type="secondary" style={{ fontSize: 11, marginTop: 4, display: 'block' }}>
          {result ? '' : 'Ctrl+Enter 快速生成'}
        </Text>
      </div>

      {/* Loading state */}
      {loading && (
        <div
          style={{
            textAlign: 'center',
            padding: 32,
            color: '#8c8c8c',
          }}
        >
          <RobotOutlined style={{ fontSize: 28, marginBottom: 10, color: '#1677ff' }} spin />
          <div style={{ fontSize: 14 }}>AI 正在生成中，请稍候...</div>
          <Text type="secondary" style={{ fontSize: 12 }}>复杂任务可能需要 15-30 秒</Text>
        </div>
      )}

      {/* Result display */}
      {result && !loading && (
        <div
          style={{
            background: '#f6f8fa',
            borderRadius: 8,
            padding: 16,
            maxHeight: 350,
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            fontSize: 14,
            lineHeight: 1.7,
            color: '#1f1f1f',
            border: '1px solid #e8e8e8',
          }}
        >
          {result}
        </div>
      )}
    </Modal>
  );
}
