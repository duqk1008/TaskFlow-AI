/**
 * TaskFlow — Vault File Viewer
 *
 * Displays cached markdown content from an Obsidian vault file.
 * Extracts and renders frontmatter metadata as tags/attributes.
 */

import { useEffect, useState, useMemo } from 'react';
import { Typography, Spin, Tag, Space, Divider, Empty } from 'antd';
import {
  TagsOutlined, LinkOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useVaultStore } from '../../../stores/vault.store';
import type { VaultFile } from '@shared/ipc/types';

const { Title, Text, Paragraph } = Typography;

// Simple markdown renderer for vault content (plain text + basic formatting)
function SimpleMarkdown({ content }: { content: string }) {
  const lines = useMemo(() => {
    return content.split('\n').map((line, i) => {
      // Headings
      if (line.startsWith('# ')) return { type: 'h1' as const, text: line.slice(2), key: i };
      if (line.startsWith('## ')) return { type: 'h2' as const, text: line.slice(3), key: i };
      if (line.startsWith('### ')) return { type: 'h3' as const, text: line.slice(4), key: i };
      if (line.startsWith('#### ')) return { type: 'h4' as const, text: line.slice(5), key: i };

      // Horizontal rule
      if (/^[-*_]{3,}\s*$/.test(line)) return { type: 'hr' as const, text: '', key: i };

      // List items
      if (line.match(/^[\s]*[-*+]\s+/)) return { type: 'li' as const, text: line.replace(/^[\s]*[-*+]\s+/, ''), key: i };
      if (line.match(/^[\s]*\d+[.)]\s+/)) return { type: 'li' as const, text: line.replace(/^[\s]*\d+[.)]\s+/, ''), key: i };

      // Empty line
      if (!line.trim()) return { type: 'empty' as const, text: '', key: i };

      // Blockquote
      if (line.startsWith('> ')) return { type: 'blockquote' as const, text: line.slice(2), key: i };

      // Default paragraph
      return { type: 'p' as const, text: line, key: i };
    });
  }, [content]);

  return (
    <div>
      {lines.map((line) => {
        switch (line.type) {
          case 'h1':
            return <Title level={3} style={{ marginTop: 8, marginBottom: 4, fontSize: 20 }} key={line.key}>{line.text}</Title>;
          case 'h2':
            return <Title level={4} style={{ marginTop: 6, marginBottom: 4, fontSize: 17 }} key={line.key}>{line.text}</Title>;
          case 'h3':
            return <Title level={5} style={{ marginTop: 4, marginBottom: 2, fontSize: 15 }} key={line.key}>{line.text}</Title>;
          case 'h4':
            return <Text strong style={{ display: 'block', marginTop: 4, fontSize: 14 }} key={line.key}>{line.text}</Text>;
          case 'hr':
            return <Divider key={line.key} />;
          case 'li':
            return <div key={line.key} style={{ paddingLeft: 16, marginBottom: 2 }}><Text>• {line.text}</Text></div>;
          case 'blockquote':
            return (
              <div key={line.key} style={{ borderLeft: '3px solid #d9d9d9', paddingLeft: 12, margin: '4px 0', color: '#8c8c8c' }}>
                <Text type="secondary">{line.text}</Text>
              </div>
            );
          case 'empty':
            return <div key={line.key} style={{ height: 8 }} />;
          default:
            return <Paragraph key={line.key} style={{ marginBottom: 2, whiteSpace: 'pre-wrap' }}>{line.text}</Paragraph>;
        }
      })}
    </div>
  );
}

export function VaultFileViewer() {
  const { selectedFile, setSelectedFile, selectFile, setViewMode } = useVaultStore();
  const [loading, setLoading] = useState(false);

  // If selectedFile is set from the store but content is empty, try to load from IPC
  useEffect(() => {
    if (selectedFile && !selectedFile.content) {
      setLoading(true);
      // We already have the content cached in the selectedFile from the list
      // If it's empty, the file was just created with no content
      setLoading(false);
    }
  }, [selectedFile]);

  if (!selectedFile) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#bfbfbf' }}>
        <Empty description="选择一个文件查看内容" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      </div>
    );
  }

  const { title, relativePath, content, tags, aliases, frontmatter } = selectedFile;

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', padding: '8px 0' }}>
      {/* File header */}
      <div style={{ marginBottom: 16 }}>
        <Space style={{ marginBottom: 4 }}>
          <Title level={3} style={{ margin: 0, fontSize: 22 }}>{title}</Title>
        </Space>
        <div style={{ marginTop: 6 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            <FileTextOutlined style={{ marginRight: 4 }} />
            {relativePath}
          </Text>
        </div>

        {/* Tags */}
        {tags && tags.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Space size={4} wrap>
              <TagsOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
              {tags.map((tag: string) => (
                <Tag key={tag} color="purple" style={{ fontSize: 11, margin: 0 }}>#{tag}</Tag>
              ))}
            </Space>
          </div>
        )}

        {/* Aliases */}
        {aliases && aliases.length > 0 && (
          <div style={{ marginTop: 6 }}>
            <Space size={4} wrap>
              <LinkOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
              {aliases.map((alias: string) => (
                <Tag key={alias} color="blue" style={{ fontSize: 11, margin: 0 }}>{alias}</Tag>
              ))}
            </Space>
          </div>
        )}

        {/* Other frontmatter fields */}
        {frontmatter && Object.keys(frontmatter).filter(k => !['title', 'tags', 'aliases'].includes(k)).length > 0 && (
          <div style={{ marginTop: 8, fontSize: 12, color: '#8c8c8c' }}>
            {Object.entries(frontmatter)
              .filter(([k]) => !['title', 'tags', 'aliases'].includes(k))
              .slice(0, 6)
              .map(([k, v]) => (
                <span key={k} style={{ marginRight: 12 }}>
                  <Text type="secondary" style={{ fontSize: 11 }}>{k}: {String(v)}</Text>
                </span>
              ))
            }
          </div>
        )}
      </div>

      <Divider style={{ margin: '12px 0' }} />

      {/* Content */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
      ) : content ? (
        <div style={{ lineHeight: 1.7, fontSize: 14 }}>
          <SimpleMarkdown content={content} />
        </div>
      ) : (
        <Empty description="文件内容为空" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
    </div>
  );
}
