/**
 * TaskFlow — Global Floating AI Button (Draggable)
 *
 * A floating action button that can be dragged to any position on screen.
 * Available across all modules/pages. Click to open the AI chat panel.
 * Position is persisted to localStorage.
 */

import { useState, useEffect, useRef, useCallback, memo } from 'react';
import { Tooltip, Badge } from 'antd';
import { RobotOutlined, CloseOutlined } from '@ant-design/icons';

interface FloatingAIButtonProps {
  onClick: () => void;
  open: boolean;
}

const STORAGE_KEY = 'taskflow_aiFabPos';
const DEFAULT_POS = { x: 0, y: 0 }; // offset from bottom-right corner

export const FloatingAIButton = memo(function FloatingAIButton({ onClick, open }: FloatingAIButtonProps) {
  const [showPulse, setShowPulse] = useState(true);
  const [position, setPosition] = useState<{ right: number; bottom: number }>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.right === 'number' && typeof parsed.bottom === 'number') {
          return { right: parsed.right, bottom: parsed.bottom };
        }
      }
    } catch { /* ignore */ }
    return { right: 32, bottom: 32 };
  });

  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    startX: number; startY: number;
    startRight: number; startBottom: number;
    currentRight: number; currentBottom: number;
    moved: boolean;
  } | null>(null);
  const buttonRef = useRef<HTMLDivElement>(null);

  // Show pulse animation on initial mount, stop after 3s
  useEffect(() => {
    const timer = setTimeout(() => setShowPulse(false), 3000);
    return () => clearTimeout(timer);
  }, []);

  // Persist position
  const persistPosition = useCallback((right: number, bottom: number) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ right, bottom }));
    } catch { /* ignore */ }
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // Only left-click drag
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startRight: position.right,
      startBottom: position.bottom,
      currentRight: position.right,
      currentBottom: position.bottom,
      moved: false,
    };
    setDragging(true);

    const handleMouseMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragRef.current.moved = true;
      }
      const newRight = Math.max(8, Math.min(window.innerWidth - 60, dragRef.current.startRight - dx));
      const newBottom = Math.max(8, Math.min(window.innerHeight - 60, dragRef.current.startBottom - dy));
      dragRef.current.currentRight = newRight;
      dragRef.current.currentBottom = newBottom;
      setPosition({ right: newRight, bottom: newBottom });
    };

    const handleMouseUp = () => {
      if (dragRef.current) {
        persistPosition(dragRef.current.currentRight, dragRef.current.currentBottom);
        if (dragRef.current.moved) justDraggedRef.current = true;
      }
      dragRef.current = null;
      setDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [position, persistPosition]);

  const justDraggedRef = useRef(false);

  const handleClick = useCallback((e: React.MouseEvent) => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      e.stopPropagation();
      return;
    }
    onClick();
  }, [onClick]);

  return (
    <Tooltip title={open ? '关闭 AI 助手' : 'AI 智能助手'} placement="left">
      <div
        ref={buttonRef}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        style={{
          position: 'fixed',
          right: position.right,
          bottom: position.bottom,
          zIndex: 1050,
          cursor: dragging ? 'grabbing' : 'grab',
          userSelect: 'none',
          transition: dragging ? 'none' : 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        <Badge dot color="#52c41a" offset={[-2, 2]}>
          <div
            className={[
              showPulse && !open ? 'tf-ai-fab-pulse' : '',
              'tf-fab',
              open ? 'is-open' : '',
            ].filter(Boolean).join(' ')}
            style={dragging ? {
              transform: 'scale(1.1)',
              opacity: 0.9,
              boxShadow: '0 12px 40px rgba(22,119,255,0.5), 0 4px 16px rgba(22,119,255,0.3)',
              border: '2px solid rgba(22,119,255,0.6)',
              transition: 'none',
            } : undefined}
          >
            {open ? <CloseOutlined /> : <RobotOutlined />}
          </div>
        </Badge>
      </div>
    </Tooltip>
  );
});
