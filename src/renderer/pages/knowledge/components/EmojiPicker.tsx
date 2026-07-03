/**
 * TaskFlow — Emoji Picker Component
 *
 * Popover with categorized emoji grid for selecting page icons.
 */

import { useState } from 'react';
import { Popover, Input } from 'antd';
import { EMOJI_CATEGORIES } from '@shared/data/emojis';

interface EmojiPickerProps {
  value?: string | null;
  onChange?: (emoji: string) => void;
  children?: React.ReactNode;
}

export function EmojiPicker({ value, onChange, children }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const allEmojis = EMOJI_CATEGORIES.flatMap(c => c.emojis);
  const filteredCategories = search
    ? [{ name: '搜索结果', emojis: allEmojis.filter(e => e.includes(search)) }]
    : EMOJI_CATEGORIES;

  const handleSelect = (emoji: string) => {
    onChange?.(emoji);
    setOpen(false);
  };

  const content = (
    <div style={{ width: 260, maxHeight: 260, overflow: 'auto' }}>
      <Input
        size="small"
        placeholder="搜索 emoji..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ marginBottom: 8, borderRadius: 4, fontSize: 12 }}
        allowClear
      />
      {filteredCategories.map((category) => (
        <div key={category.name} style={{ marginBottom: 8 }}>
          <div
            style={{
              fontSize: 11,
              color: '#8c8c8c',
              marginBottom: 4,
              fontWeight: 500,
            }}
          >
            {category.name}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
            {category.emojis.map((emoji) => (
              <span
                key={emoji}
                onClick={() => handleSelect(emoji)}
                style={{
                  width: 32,
                  height: 32,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  borderRadius: 4,
                  fontSize: 18,
                  background: value === emoji ? '#e6f4ff' : 'transparent',
                  border: value === emoji ? '1px solid #1677ff' : '1px solid transparent',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#f5f5f5';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = value === emoji ? '#e6f4ff' : 'transparent';
                }}
                title={emoji}
              >
                {emoji}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottomLeft"
      styles={{ body: { padding: 12 } }}
    >
      {children || (
        <span
          style={{ cursor: 'pointer', fontSize: 22, lineHeight: 1 }}
          title="点击更换图标"
        >
          {value || '📄'}
        </span>
      )}
    </Popover>
  );
}
