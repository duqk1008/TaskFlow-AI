/**
 * TaskFlow — AI Deep Search Panel
 *
 * Semantic search across knowledge base pages using AI.
 * Provides context-aware search results with page references.
 */

import { useState, useCallback, useRef } from 'react';
import { Input, Button, Spin, Typography, Empty, Space, Tag, message, Card } from 'antd';
import {
  SearchOutlined, ThunderboltOutlined, FileTextOutlined,
  LinkOutlined, RobotOutlined, ClearOutlined,
} from '@ant-design/icons';
import { ipc } from '../../../ipc';

const { Text, Paragraph, Title } = Typography;
const { TextArea } = Input;

export function AiSearchPanel() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<any>(null);

  const handleSearch = useCallback(async () => {
    const q = query.trim();
    if (!q) {
      message.warning('请输入搜索内容');
      return;
    }

    setLoading(true);
    setResult('');
    setHasSearched(true);

    try {
      const configResult = await ipc.invoke('ai:getPreferredConfig');
      const configId = configResult.success ? configResult.data?.id : undefined;

      if (!configId) {
        setResult('⚠️ 请先在系统设置中配置 AI 模型，然后重试。');
        setLoading(false);
        return;
      }

      const searchResult = await ipc.invoke('ai:kbDeepSearch', {
        query: q,
        configId,
      });

      if (searchResult.success && searchResult.data) {
        setResult(searchResult.data);
      } else {
        setResult(`⚠️ 搜索失败: ${searchResult.error || '未知错误'}`);
      }
    } catch (e: any) {
      setResult(`⚠️ 搜索出错: ${e.message || '未知错误'}`);
    } finally {
      setLoading(false);
    }
  }, [query]);

  const handleClear = () => {
    setQuery('');
    setResult('');
    setHasSearched(false);
    inputRef.current?.focus();
  };

  return (
    <div style={{ padding: '8px 0' }}>
      {/* Search input */}
      <div style={{ marginBottom: 16 }}>
        <Space.Compact style={{ width: '100%' }}>
          <TextArea
            ref={inputRef}
            placeholder="AI 深度搜索 — 在知识库中进行语义检索，支持自然语言提问..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSearch();
              }
            }}
            rows={2}
            style={{ borderRadius: '8px 0 0 8px', fontSize: 13 }}
            disabled={loading}
          />
          <Button
            type="primary"
            icon={loading ? <Spin size="small" /> : <ThunderboltOutlined />}
            onClick={handleSearch}
            loading={loading}
            style={{
              borderRadius: '0 8px 8px 0',
              height: 'auto',
              minHeight: 54,
              padding: '0 16px',
            }}
          >
            AI 深度搜索
          </Button>
        </Space.Compact>
        <Text type="secondary" style={{ fontSize: 11, marginTop: 4, display: 'block' }}>
          支持自然语言搜索，AI 会在知识库所有页面中进行语义匹配
        </Text>
      </div>

      {/* Quick suggestions */}
      {!hasSearched && !loading && (
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>
            试试这些：
          </Text>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[
              '最近更新的内容有哪些？',
              '关于项目管理的文档在哪里？',
              '查找所有与技术架构相关的内容',
              '总结知识库的主要内容',
            ].map((suggestion) => (
              <Tag
                key={suggestion}
                style={{ cursor: 'pointer', margin: 0, fontSize: 12, padding: '2px 8px' }}
                onClick={() => {
                  setQuery(suggestion);
                  inputRef.current?.focus();
                }}
              >
                {suggestion}
              </Tag>
            ))}
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div
          style={{
            textAlign: 'center',
            padding: 32,
          }}
        >
          <RobotOutlined style={{ fontSize: 32, color: '#1677ff', marginBottom: 12 }} spin />
          <div style={{ fontSize: 14, color: '#8c8c8c' }}>
            AI 正在深度搜索知识库...
          </div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            正在理解语义并匹配相关内容
          </Text>
        </div>
      )}

      {/* Result */}
      {result && !loading && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Space>
              <FileTextOutlined style={{ color: '#1677ff' }} />
              <Text strong style={{ fontSize: 14 }}>搜索结果</Text>
            </Space>
            <Button size="small" icon={<ClearOutlined />} onClick={handleClear}>
              清除
            </Button>
          </div>

          <div
            style={{
              background: '#f6f8fa',
              borderRadius: 10,
              padding: 16,
              maxHeight: 400,
              overflow: 'auto',
              fontSize: 14,
              lineHeight: 1.7,
              color: '#1f1f1f',
              border: '1px solid #e8e8e8',
            }}
          >
            {/* Render markdown-like result */}
            <div
              style={{ whiteSpace: 'pre-wrap' }}
              dangerouslySetInnerHTML={{
                __html: result
                  .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                  .replace(/## (.*)/g, '<h3 style="margin:12px 0 6px;font-size:15px">$1</h3>')
                  .replace(/- (.*)/g, '<div style="margin:2px 0 2px 12px">• $1</div>')
                  .replace(/\n/g, '<br/>')
              }}
            />
          </div>
        </div>
      )}

      {/* Empty state after search with no result */}
      {hasSearched && !result && !loading && (
        <Empty
          description="未找到相关内容"
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        >
          <Text type="secondary" style={{ fontSize: 12 }}>
            尝试使用不同的关键词或更具体的描述
          </Text>
        </Empty>
      )}
    </div>
  );
}
