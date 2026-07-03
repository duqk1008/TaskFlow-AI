import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { PersonalStackParamList } from '../../navigation/AppNavigator';
import { queryFirst, execute } from '../../database/database';
import type { Priority } from '../../shared/types/common';
import { PRIORITY_LABELS, PRIORITY_COLORS } from '../../shared/types/common';

type DetailRoute = RouteProp<PersonalStackParamList, 'PersonalDetail'>;

interface PersonalTask {
  id: string;
  title: string;
  description?: string;
  listName?: string;
  priority?: string;
  dueDate?: string;
  notes?: string;
  isCompleted: number;
  createdAt: string;
}

export default function PersonalDetailScreen() {
  const route = useRoute<DetailRoute>();
  const nav = useNavigation();
  const { taskId } = route.params;

  const [task, setTask] = useState<PersonalTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  // Edit form
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formPriority, setFormPriority] = useState('P2');
  const [formDueDate, setFormDueDate] = useState('');

  const loadTask = async () => {
    try {
      const t = await queryFirst<PersonalTask>(
        'SELECT * FROM personal_tasks WHERE id = ?',
        [taskId],
      );
      if (t) {
        setTask(t);
        setFormTitle(t.title || '');
        setFormDesc(t.description || '');
        setFormNotes(t.notes || '');
        setFormPriority(t.priority || 'P2');
        setFormDueDate(t.dueDate || '');
      }
    } catch (err) {
      console.error('[PersonalDetail] Load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTask();
  }, [taskId]);

  const handleSave = async () => {
    if (!task) return;
    try {
      await execute(
        `UPDATE personal_tasks
         SET title = ?, description = ?, notes = ?, priority = ?, due_date = ?, is_completed = ?
         WHERE id = ?`,
        [formTitle, formDesc || null, formNotes || null, formPriority, formDueDate || null, task.isCompleted, task.id],
      );
      setEditing(false);
      await loadTask();
      Alert.alert('保存成功');
    } catch (err) {
      console.error('[PersonalDetail] Save error:', err);
      Alert.alert('保存失败');
    }
  };

  const toggleComplete = async () => {
    if (!task) return;
    try {
      await execute('UPDATE personal_tasks SET is_completed = ? WHERE id = ?', [
        task.isCompleted ? 0 : 1,
        task.id,
      ]);
      await loadTask();
    } catch (err) {
      console.error('[PersonalDetail] Toggle error:', err);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1677ff" />
      </View>
    );
  }

  if (!task) {
    return (
      <View style={styles.centerContainer}>
        <Text style={{ color: '#999' }}>任务未找到</Text>
      </View>
    );
  }

  const PRIORITIES = ['P1', 'P2', 'P3'];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header Card */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Text style={styles.sectionTitle}>任务详情</Text>
          <TouchableOpacity onPress={() => setEditing(!editing)}>
            <Text style={styles.editBtn}>{editing ? '取消' : '编辑'}</Text>
          </TouchableOpacity>
        </View>

        {editing ? (
          <>
            <Text style={styles.fieldLabel}>标题</Text>
            <TextInput style={styles.textInput} value={formTitle} onChangeText={setFormTitle} placeholder="任务标题" />

            <Text style={styles.fieldLabel}>描述</Text>
            <TextInput
              style={[styles.textInput, styles.multilineInput]}
              value={formDesc}
              onChangeText={setFormDesc}
              multiline
              placeholder="描述信息"
            />

            <Text style={styles.fieldLabel}>优先级</Text>
            <View style={styles.priorityRow}>
              {PRIORITIES.map(p => (
                <TouchableOpacity
                  key={p}
                  style={[
                    styles.priorityOption,
                    { backgroundColor: formPriority === p ? PRIORITY_COLORS[p as Priority] : '#f0f0f0' },
                  ]}
                  onPress={() => setFormPriority(p)}
                >
                  <Text style={{ color: formPriority === p ? '#fff' : '#666', fontWeight: '600', fontSize: 13 }}>
                    {PRIORITY_LABELS[p as Priority]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>截止日期</Text>
            <TextInput
              style={styles.textInput}
              value={formDueDate}
              onChangeText={setFormDueDate}
              placeholder="YYYY-MM-DD"
            />

            <Text style={styles.fieldLabel}>备注</Text>
            <TextInput
              style={[styles.textInput, styles.multilineInput]}
              value={formNotes}
              onChangeText={setFormNotes}
              multiline
              placeholder="备注信息"
            />

            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveBtnText}>保存</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.taskTitle}>{task.title}</Text>

            <TouchableOpacity style={styles.completeRow} onPress={toggleComplete}>
              <View style={[styles.checkbox, task.isCompleted === 1 && styles.checkboxDone]}>
                {task.isCompleted === 1 && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <Text style={[styles.completeText, task.isCompleted === 1 && styles.completeTextDone]}>
                {task.isCompleted === 1 ? '已完成' : '标记为完成'}
              </Text>
            </TouchableOpacity>

            {task.description ? (
              <>
                <Text style={styles.sectionTitle}>描述</Text>
                <Text style={styles.bodyText}>{task.description}</Text>
              </>
            ) : null}

            <View style={styles.infoSection}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>优先级</Text>
                {task.priority ? (
                  <View style={[styles.priorityBadge, { backgroundColor: PRIORITY_COLORS[task.priority as Priority] }]}>
                    <Text style={styles.priorityBadgeText}>{PRIORITY_LABELS[task.priority as Priority]}</Text>
                  </View>
                ) : (
                  <Text style={styles.infoValue}>-</Text>
                )}
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>清单</Text>
                <Text style={styles.infoValue}>{task.listName || '默认'}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>截止日期</Text>
                <Text style={styles.infoValue}>{task.dueDate || '-'}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>创建时间</Text>
                <Text style={styles.infoValue}>{task.createdAt?.split('T')[0] || '-'}</Text>
              </View>
            </View>

            {task.notes ? (
              <>
                <Text style={styles.sectionTitle}>备注</Text>
                <Text style={styles.bodyText}>{task.notes}</Text>
              </>
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  contentContainer: { padding: 16, paddingBottom: 40 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  taskTitle: { fontSize: 18, fontWeight: '700', color: '#1a1a1a', marginBottom: 12 },
  editBtn: { fontSize: 14, color: '#1677ff', fontWeight: '600' },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: '#999', marginTop: 12, marginBottom: 4 },
  bodyText: { fontSize: 14, color: '#333', lineHeight: 22 },
  completeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, paddingVertical: 8 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#1677ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  checkboxDone: { backgroundColor: '#52c41a', borderColor: '#52c41a' },
  checkmark: { color: '#fff', fontWeight: '700', fontSize: 12 },
  completeText: { fontSize: 14, color: '#1677ff', fontWeight: '500' },
  completeTextDone: { color: '#52c41a' },
  infoSection: { marginTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#f0f0f0', paddingTop: 8 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f0f0f0',
  },
  infoLabel: { fontSize: 13, color: '#999' },
  infoValue: { fontSize: 13, color: '#333', fontWeight: '500' },
  priorityBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  priorityBadgeText: { fontSize: 11, color: '#fff', fontWeight: '600' },
  priorityRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  priorityOption: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
  },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#666', marginBottom: 6, marginTop: 8 },
  textInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
  },
  multilineInput: { minHeight: 60, textAlignVertical: 'top' },
  saveBtn: {
    backgroundColor: '#1677ff',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  saveBtnText: { fontSize: 15, color: '#fff', fontWeight: '600' },
});
