/**
 * TaskFlow — Collapsible Stats (left sidebar)
 */
import { useState, memo } from 'react';
import { Progress, Typography } from 'antd';
import type { PersonalTaskStats } from '../types';

const { Text } = Typography;

export const CollapsibleStats = memo(function CollapsibleStats({ stats }: { stats: PersonalTaskStats }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div>
      <div
        onClick={() => setExpanded(!expanded)}
        style={{
          cursor: 'pointer', userSelect: 'none', fontSize: 12, fontWeight: 600,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '4px 0', borderRadius: 4,
        }}
      >
        <span>📊 历史统计</span>
        <span style={{ fontSize: 10, color: '#999', transition: 'transform 0.2s', transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)' }}>▶</span>
      </div>

      {expanded && (
        <div style={{ paddingLeft: 4, marginTop: 4 }}>
          {/* Today / Week / Month summary */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
            <div style={{ flex: 1, textAlign: 'center', background: 'var(--menu-selected-bg, #e6f4ff)', borderRadius: 6, padding: '4px 2px' }}>
              <div style={{ fontSize: 10, color: '#999' }}>今日</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#1677ff' }}>{stats.todayCompleted}/{stats.todayTotal}</div>
            </div>
            <div style={{ flex: 1, textAlign: 'center', background: '#f6ffed', borderRadius: 6, padding: '4px 2px' }}>
              <div style={{ fontSize: 10, color: '#999' }}>本周</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#52c41a' }}>{stats.weekCompleted}/{stats.weekTotal}</div>
            </div>
            <div style={{ flex: 1, textAlign: 'center', background: '#fff7e6', borderRadius: 6, padding: '4px 2px' }}>
              <div style={{ fontSize: 10, color: '#999' }}>本月</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#fa8c16' }}>{stats.monthCompleted}/{stats.monthTotal}</div>
            </div>
          </div>

          {/* List breakdown */}
          {stats.listBreakdown.length > 0 && (
            <div style={{ marginBottom: 6 }}>
              {stats.listBreakdown.map(lb => (
                <div key={lb.listName} style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                  <span style={{ fontSize: 11, minWidth: 50, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lb.listName}</span>
                  <Progress
                    percent={lb.total > 0 ? Math.round(lb.completed / lb.total * 100) : 0}
                    size="small" style={{ flex: 1, marginBottom: 0 }}
                    format={() => `${lb.completed}/${lb.total}`}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Period trend (last 5 weeks) */}
          {stats.periodData.length > 0 && (
            <div>
              <div style={{ fontSize: 10, color: '#999', marginBottom: 4 }}>近5周趋势</div>
              <div style={{ display: 'flex', gap: 2 }}>
                {stats.periodData.slice(-5).map(pd => (
                  <div key={pd.period} style={{ flex: 1, textAlign: 'center' }}>
                    <div style={{ fontSize: 9, color: '#999', marginBottom: 1 }}>{pd.period.slice(-2)}</div>
                    <Progress
                      type="circle"
                      percent={pd.total > 0 ? Math.round(pd.completed / pd.total * 100) : 0}
                      size={28}
                      format={() => `${pd.completed}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
