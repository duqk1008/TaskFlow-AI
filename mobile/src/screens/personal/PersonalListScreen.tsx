import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  Alert,
  RefreshControl,
  Modal,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { PersonalStackParamList } from '../../navigation/AppNavigator';
import { queryAll, execute, generateId } from '../../database/database';
import type { Priority } from '../../shared/types/common';
import { PRIORITY_LABELS, PRIORITY_COLORS } from '../../shared/types/common';

type Nav = NativeStackNavigationProp<PersonalStackParamList, 'PersonalList'>;

interface PersonalTask {
  id: string;
  title: string;
  description?: string;
  listName?: string;
  priority?: string;
  dueDate?: string;
  isCompleted: number;
  createdAt: string;
}

const LISTS = ['全部', '工作', '学习', '个人'];
const LIST_VALUES: Record<string, string | undefined> = {
  '全部': undefined,
  '工作': '工作',
  '学习': '学习',
  '个人': '个人',
};

export default function PersonalListScreen() {
  const nav = useNavigation<Nav>();
  const [tasks, setTasks] = useState<PersonalTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeList, setActiveList] = useState('全部');
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState('P2');
  const [newList, setNewList] = useState('工作');

  const loadTasks = useCallback(async () => {
    try {
      const listVal = LIST_VALUES[activeList];
      let sql = 'SELECT * FROM personal_tasks';
      const params: string[] = [];

      if (listVal !== undefined) {
        sql += ' WHERE list_name = ?';
        params.push(listVal);
      }

      sql += ' ORDER BY is_completed ASC, created_at DESC LIMIT 100';

      const rows = await queryAll<PersonalTask>(sql, params);
      setTasks(rows);
    } catch (err) {
      console.error('[PersonalList] Load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeList]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const onRefresh = () => {
    setRefreshing(true);
    loadTasks();
  };

  const toggleComplete = async (task: PersonalTask) => {
    try {
      await execute('UPDATE personal_tasks SET is_completed = ? WHERE id = ?', [
        task.isCompleted ? 0 : 1,
        task.id,
      ]);
      await loadTasks();
    } catch (err) {
      console.error('[PersonalList] Toggle error:', err);
    }
  };

  const handleAdd = async () => {
    if (!newTitle.trim()) {
      Alert.alert('提示', '请输入任务标题');
      return;
    }
    try {
      const id = generateId();
      const now = new Date().toISOString();
      await execute(
        `INSERT INTO personal_tasks (id, title, list_name, priority, tags, is_completed, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        [id, newTitle.trim(), newList, newPriority, '[]', 'admin', now],
      );
      setShowAdd(false);
      setNewTitle('');
      await loadTasks();
    } catch (err) {
      console.error('[PersonalList] Add error:', err);
    }
  };

  const handleDelete = (task: PersonalTask) => {
    Alert.alert('确认删除', `删除"${task.title}"？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await execute('DELETE FROM personal_tasks WHERE id = ?', [task.id]);
            await loadTasks();
          } catch (err) {
            console.error('[PersonalList] Delete error:', err);
          }
        },
      },
    ]);
  };

  const renderTask = ({ item }: { item: PersonalTask }) => (
    <TouchableOpacity
      style={[styles.taskCard, item.isCompleted === 1 && styles.taskCardDone]}
      onPress={() => nav.navigate('PersonalDetail', { taskId: item.id })}
      onLongPress={() => handleDelete(item)}
      activeOpacity={0.7}
    >
      <TouchableOpacity style={styles.checkbox} onPress={() => toggleComplete(item)}>
        <Text style={styles.checkboxText}>{item.isCompleted === 1 ? '✓' : ''}</Text>
      </TouchableOpacity>
      <View style={styles.taskContent}>
        <Text style={[styles.taskTitle, item.isCompleted === 1 && styles.taskTitleDone]} numberOfLines={1}>
          {item.title}
        </Text>
        {item.description ? (
          <Text style={styles.taskDesc} numberOfLines={1}>
            {item.description}
          </Text>
        ) : null}
        <View style={styles.taskMeta}>
          {item.priority ? (
            <View style={[styles.priorityBadge, { backgroundColor: PRIORITY_COLORS[item.priority as Priority] || '#8c8c8c' }]}>
              <Text style={styles.priorityText}>{PRIORITY_LABELS[item.priority as Priority]}</Text>
            </View>
          ) : null}
          {item.dueDate ? <Text style={styles.dueText}>截止: {item.dueDate}</Text> : null}
          <Text style={styles.listTag}>{item.listName || '默认'}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1677ff" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>个人任务</Text>
        <Text style={styles.headerCount}>{tasks.length} 项</Text>
      </View>

      {/* List Tabs */}
      <View style={styles.listTabRow}>
        {LISTS.map(list => (
          <TouchableOpacity
            key={list}
            style={[styles.listTab, activeList === list && styles.listTabActive]}
            onPress={() => setActiveList(list)}
          >
            <Text style={[styles.listTabText, activeList === list && styles.listTabTextActive]}>
              {list}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Task List */}
      <FlatList
        data={tasks}
        keyExtractor={item => item.id}
        renderItem={renderTask}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1677ff']} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📝</Text>
            <Text style={styles.emptyText}>暂无个人任务</Text>
            <Text style={styles.emptySubText}>点击下方 + 按钮添加</Text>
          </View>
        }
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setShowAdd(true)}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* Add Modal */}
      <Modal visible={showAdd} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>新建个人任务</Text>

            <TextInput
              style={styles.modalInput}
              placeholder="任务标题"
              placeholderTextColor="#999"
              value={newTitle}
              onChangeText={setNewTitle}
              autoFocus
            />

            <Text style={styles.modalLabel}>优先级</Text>
            <View style={styles.priorityRow}>
              {['P1', 'P2', 'P3'].map(p => (
                <TouchableOpacity
                  key={p}
                  style={[styles.priorityOption, newPriority === p && { backgroundColor: PRIORITY_COLORS[p as Priority] }]}
                  onPress={() => setNewPriority(p)}
                >
                  <Text style={[styles.priorityOptionText, newPriority === p && { color: '#fff' }]}>
                    {PRIORITY_LABELS[p as Priority]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.modalLabel}>清单</Text>
            <View style={styles.priorityRow}>
              {['工作', '学习', '个人'].map(l => (
                <TouchableOpacity
                  key={l}
                  style={[styles.listOption, newList === l && styles.listOptionActive]}
                  onPress={() => setNewList(l)}
                >
                  <Text style={[styles.listOptionText, newList === l && styles.listOptionTextActive]}>
                    {l}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAdd(false)}>
                <Text style={styles.cancelBtnText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleAdd}>
                <Text style={styles.confirmBtnText}>创建</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f5f5' },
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
  listTabRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  listTab: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f0f0f0',
  },
  listTabActive: { backgroundColor: '#1677ff' },
  listTabText: { fontSize: 14, color: '#666' },
  listTabTextActive: { color: '#fff', fontWeight: '600' },
  listContent: { padding: 16, paddingBottom: 80 },
  taskCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  taskCardDone: { opacity: 0.6 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#1677ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxText: { fontSize: 12, color: '#1677ff', fontWeight: '700' },
  taskContent: { flex: 1 },
  taskTitle: { fontSize: 15, fontWeight: '500', color: '#1a1a1a', marginBottom: 2 },
  taskTitleDone: { textDecorationLine: 'line-through', color: '#999' },
  taskDesc: { fontSize: 12, color: '#999', marginBottom: 4 },
  taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  priorityBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 3 },
  priorityText: { fontSize: 10, color: '#fff', fontWeight: '600' },
  dueText: { fontSize: 11, color: '#999' },
  listTag: { fontSize: 11, color: '#1677ff', backgroundColor: '#e6f7ff', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 3 },
  emptyContainer: { alignItems: 'center', paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: '#999' },
  emptySubText: { fontSize: 13, color: '#bbb', marginTop: 4 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#1677ff',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1677ff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  fabText: { fontSize: 28, color: '#fff', lineHeight: 30 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#1a1a1a', marginBottom: 16 },
  modalInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: '#333',
    marginBottom: 16,
  },
  modalLabel: { fontSize: 13, fontWeight: '600', color: '#666', marginBottom: 8 },
  priorityRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  priorityOption: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#f0f0f0',
  },
  priorityOptionText: { fontSize: 13, color: '#666', fontWeight: '500' },
  listOption: { paddingHorizontal: 20, paddingVertical: 8, borderRadius: 6, backgroundColor: '#f0f0f0' },
  listOptionActive: { backgroundColor: '#e6f7ff' },
  listOptionText: { fontSize: 13, color: '#666' },
  listOptionTextActive: { color: '#1677ff', fontWeight: '600' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  cancelBtn: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8, backgroundColor: '#f0f0f0' },
  cancelBtnText: { fontSize: 14, color: '#666' },
  confirmBtn: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8, backgroundColor: '#1677ff' },
  confirmBtnText: { fontSize: 14, color: '#fff', fontWeight: '600' },
});
