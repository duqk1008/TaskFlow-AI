/**
 * TaskFlow — Emoji Categories for Page Icons
 *
 * Hardcoded emoji categories organized by theme.
 * No external dependencies needed.
 */

export interface EmojiCategory {
  name: string;
  emojis: string[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    name: '常用',
    emojis: ['📝', '📄', '📁', '📊', '📋', '✅', '📌', '🎯', '⭐', '💡', '🔧', '📚', '🗂️', '📎', '📃', '🔖'],
  },
  {
    name: '项目',
    emojis: ['🚀', '📈', '📉', '🏗️', '⚙️', '🔨', '🧪', '🔄', '📦', '🏆', '🎯', '📊', '📋', '🗓️'],
  },
  {
    name: '文档',
    emojis: ['📖', '📓', '📒', '📕', '📗', '📘', '📙', '📑', '🔏', '📰', '📜', '📃', '🗞️', '📚'],
  },
  {
    name: '沟通',
    emojis: ['💬', '🗣️', '📢', '📧', '✉️', '💌', '📞', '📱', '💻', '🖥️', '⌨️', '🖨️'],
  },
  {
    name: '任务',
    emojis: ['✅', '☑️', '✔️', '📝', '✍️', '📋', '📌', '📍', '🎯', '🏁', '🚩', '⏰', '⌛', '📅'],
  },
  {
    name: '创意',
    emojis: ['💡', '✨', '🌟', '🎨', '🖌️', '✏️', '🖊️', '📐', '🔬', '🔭', '🧠', '💭'],
  },
  {
    name: '系统',
    emojis: ['⚙️', '🔧', '🛠️', '🔩', '📡', '🖧', '🌐', '🔒', '🔑', '🛡️', '💾', '🖴'],
  },
  {
    name: '其他',
    emojis: ['📌', '🔗', '🧩', '🎵', '🎶', '🌈', '☀️', '🌙', '⭐', '🔥', '💎', '🎁'],
  },
];
