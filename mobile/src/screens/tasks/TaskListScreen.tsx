import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { TaskStackParamList } from '../../navigation/AppNavigator';
import { queryAll } from '../../database/database';
import type { Priority, TaskStatus } from '../../shared/types/common';
import {
  TASK_STATUS_LABELS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
} from '../../shared/types/common';

type Nav = NativeStackNavigationProp<TaskStackParamList, 'TaskList'>;

interface TaskRow {
  id: string;
  demandCode: string;
  projectName?: string;
  description: string;
  status: string;
  priority: string;
  demandType: string;
  developer: string;
  plannedStartDate: string;
  plannedEndDate?: string;
}

const STATUS_LIST = [
  'ALL',
  'NOT_STARTED',
  'REQ_EVALUATING',
  'SOLUTION_WRITING',
  'SOLUTION_REVIEWING',
  'DEVELOPING',
  'TESTING',
  'READY_TO_DEPLOY',
  'DEPLOYED',
  'CLOSED',
  'CANCELLED',
] as const;

const STATUS_COLORS: Record<string, string> = {
  NOT_STARTED: '#8c8c8c',
  REQ_EVALUATING: '#fa8c16',
  SOLUTION_WRITING: '#fa8c16',
  SOLUTION_REVIEWING: '#fa8c16',
  DEVELOPING: '#1677ff',
  TESTING: '#722ed1',
  READY_TO_DEPLOY: '#13c2c2',
  DEPLOYED: '#52c41a',
  CLOSED: '#8c8c8c',
  CANCELLED: '#ff4d4f',
};

export default function TaskListScreen() {
  const nav = useNavigation<Nav>();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadTasks = useCallback(async () => {
    try {
      let sql = `SELECT t.id, t.demand_code, t.description, t.status, t.priority,
                        t.demand_type, t.developer, t.planned_start_date, t.planned_end_date,
                        p.name as project_name
                 FROM tasks t
                 LEFT JOIN projects p ON t.project_id = p.id`;
      const conditions: string[] = [];
      const params: string[] = [];

      if (search.trim()) {
        conditions.push('(t.description LIKE ? OR t.demand_code LIKE ? OR t.developer LIKE ?)');
        const q = `%${search.trim()}%`;
        params.push(q, q, q);
      }

      if (statusFilter !== 'ALL') {
        conditions.push('t.status = ?');
        params.push(statusFilter);
      }

      if (conditions.length > 0) {
        sql += ' WHERE ' + conditions.join(' AND ');
      }

      sql += ' ORDER BY t.created_at DESC LIMIT 100';

      const rows = await queryAll<TaskRow>(sql, params);
      setTasks(rows);
    } catch (err) {
      console.error('[TaskList] Load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const onRefresh = () => {
    setRefreshing(true);
    loadTasks();
  };

  const renderTask = ({ item }: { item: TaskRow }) => (
    <TouchableOpacity
      style={styles.taskCard}
      onPress={() => nav.navigate('TaskDetail', { taskId: item.id })}
      activeOpacity={0.7}
    >
      <View style={styles.taskHeader}>
        <Text style={styles.demandCode}>{item.demandCode}</Text>
        <View
          style={[
            styles.priorityBadge,
            { backgroundColor: PRIORITY_COLORS[item.priority as Priority] || '#8c8c8c' },
          ]}
        >
          <Text style={styles.priorityText}>{PRIORITY_LABELS[item.priority as Priority] || item.priority}</Text>
        </View>
      </View>
      <Text style={styles.taskDesc} numberOfLines={2}>
        {item.description}
      </Text>
      <View style={styles.taskMeta}>
        <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[item.status] || '#8c8c8c' }]}>
          <Text style={styles.statusText}>{TASK_STATUS_LABELS[item.status as TaskStatus] || item.status}</Text>
        </View>
        <Text style={styles.metaText}>{item.developer || '未分配'}</Text>
        <Text style={styles.metaText}>{item.projectName || ''}</Text>
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1677ff" />
        <Text style={styles.loadingText}>加载中...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>任务中心</Text>
        <Text style={styles.headerCount}>{tasks.length} 项</Text>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="搜索任务描述、编码、负责人..."
          placeholderTextColor="#999"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Status Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterRow}
        contentContainerStyle={styles.filterContent}
      >
        {STATUS_LIST.map(s => {
          const active = s === statusFilter;
          const label = s === 'ALL' ? '全部' : TASK_STATUS_LABELS[s as TaskStatus] || s;
          return (
            <TouchableOpacity
              key={s}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setStatusFilter(s)}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Task List */}
      <FlatList
        data={tasks}
        keyExtractor={item => item.id}
        renderItem={renderTask}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1677ff']} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyText}>暂无任务数据</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f5f5' },
  loadingText: { marginTop: 12, fontSize: 14, color: '#666' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 12,
    backgroundColor: '#fff',
  },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#1a1a1a' },
  headerCount: { fontSize: 13, color: '#999' },
  searchContainer: { paddingHorizontal: 16, paddingBottom: 8, backgroundColor: '#fff' },
  searchInput: {
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#333',
  },
  filterRow: { backgroundColor: '#fff', paddingBottom: 12, maxHeight: 48 },
  filterContent: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f0f0f0',
    marginRight: 8,
  },
  filterChipActive: { backgroundColor: '#1677ff' },
  filterChipText: { fontSize: 13, color: '#666' },
  filterChipTextActive: { color: '#fff', fontWeight: '600' },
  listContent: { padding: 16, paddingBottom: 32 },
  taskCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  taskHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  demandCode: { fontSize: 13, fontWeight: '600', color: '#1677ff', flex: 1 },
  priorityBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  priorityText: { fontSize: 11, color: '#fff', fontWeight: '600' },
  taskDesc: { fontSize: 15, color: '#1a1a1a', lineHeight: 22, marginBottom: 8 },
  taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  statusText: { fontSize: 11, color: '#fff', fontWeight: '500' },
  metaText: { fontSize: 12, color: '#999' },
  emptyContainer: { alignItems: 'center', paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: '#999' },
});
