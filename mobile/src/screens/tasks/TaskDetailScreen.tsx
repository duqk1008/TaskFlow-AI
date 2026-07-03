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
import type { TaskStackParamList } from '../../navigation/AppNavigator';
import { queryFirst, queryAll, execute } from '../../database/database';
import type { TaskStatus, Priority, DemandType } from '../../shared/types/common';
import {
  TASK_STATUS_LABELS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  DEMAND_TYPE_LABELS,
  STATUS_TRANSITIONS,
} from '../../shared/types/common';

type DetailRoute = RouteProp<TaskStackParamList, 'TaskDetail'>;

interface Phase {
  id: string;
  taskId: string;
  phase: string;
  plannedDate?: string;
  actualDate?: string;
  conclusion?: string;
}

interface TaskDetail {
  id: string;
  projectId: string;
  projectName?: string;
  system: string;
  module: string;
  demandType: string;
  demandCode: string;
  priority: string;
  proposer: string;
  description: string;
  plannedStartDate: string;
  plannedEndDate?: string;
  rdmLink?: string;
  developer: string;
  status: string;
  actualHours: number;
  estimatedHours?: number;
  notes?: string;
  tags: string;
  createdAt: string;
  updatedAt: string;
}

const PHASE_LABELS: Record<string, string> = {
  reqEval: '需求评估',
  solutionWrite: '方案编写',
  solutionReview: '方案评审',
  development: '开发',
  testing: '测试',
  deployment: '上线',
};

export default function TaskDetailScreen() {
  const route = useRoute<DetailRoute>();
  const nav = useNavigation();
  const { taskId } = route.params;

  const [task, setTask] = useState<TaskDetail | null>(null);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  // Edit form state
  const [formDesc, setFormDesc] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const loadDetail = async () => {
    try {
      const t = await queryFirst<TaskDetail>(
        `SELECT t.*, p.name as project_name
         FROM tasks t
         LEFT JOIN projects p ON t.project_id = p.id
         WHERE t.id = ?`,
        [taskId],
      );
      if (t) {
        setTask(t);
        setFormDesc(t.description || '');
        setFormNotes(t.notes || '');
      }

      const p = await queryAll<Phase>(
        'SELECT * FROM task_phases WHERE task_id = ? ORDER BY phase',
        [taskId],
      );
      setPhases(p);
    } catch (err) {
      console.error('[TaskDetail] Load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [taskId]);

  const handleStatusChange = async (newStatus: string) => {
    if (!task) return;
    try {
      await execute('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [
        newStatus,
        new Date().toISOString(),
        task.id,
      ]);
      await loadDetail();
    } catch (err) {
      console.error('[TaskDetail] Status update error:', err);
    }
  };

  const handleSave = async () => {
    if (!task) return;
    try {
      await execute(
        'UPDATE tasks SET description = ?, notes = ?, updated_at = ? WHERE id = ?',
        [formDesc, formNotes, new Date().toISOString(), task.id],
      );
      setEditing(false);
      await loadDetail();
      Alert.alert('保存成功', '任务信息已更新');
    } catch (err) {
      console.error('[TaskDetail] Save error:', err);
    }
  };

  const handleDelete = () => {
    if (!task) return;
    Alert.alert('确认删除', '确定要删除此任务吗？此操作不可撤销。', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await execute('DELETE FROM task_phases WHERE task_id = ?', [task.id]);
            await execute('DELETE FROM tasks WHERE id = ?', [task.id]);
            Alert.alert('已删除', '任务已删除', [{ text: 'OK', onPress: () => nav.goBack() }]);
          } catch (err) {
            console.error('[TaskDetail] Delete error:', err);
          }
        },
      },
    ]);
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

  const transitions = STATUS_TRANSITIONS[task.status as TaskStatus] || [];
  const tags = (() => {
    try {
      return JSON.parse(task.tags);
    } catch {
      return [];
    }
  })();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header Card */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Text style={styles.demandCode}>{task.demandCode}</Text>
          <TouchableOpacity onPress={() => setEditing(!editing)}>
            <Text style={styles.editBtn}>{editing ? '取消' : '编辑'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.badgeRow}>
          <View style={[styles.statusBadge, { backgroundColor: '#1677ff' }]}>
            <Text style={styles.badgeText}>{TASK_STATUS_LABELS[task.status as TaskStatus] || task.status}</Text>
          </View>
          <View style={[styles.priorityBadge, { backgroundColor: PRIORITY_COLORS[task.priority as Priority] || '#8c8c8c' }]}>
            <Text style={styles.badgeText}>{PRIORITY_LABELS[task.priority as Priority] || task.priority}</Text>
          </View>
          <View style={styles.typeBadge}>
            <Text style={styles.typeBadgeText}>{DEMAND_TYPE_LABELS[task.demandType as DemandType] || task.demandType}</Text>
          </View>
        </View>

        {/* Description */}
        {editing ? (
          <View style={{ marginTop: 12 }}>
            <Text style={styles.fieldLabel}>任务描述</Text>
            <TextInput
              style={styles.textInput}
              value={formDesc}
              onChangeText={setFormDesc}
              multiline
              placeholder="请输入任务描述"
            />
            <Text style={styles.fieldLabel}>备注</Text>
            <TextInput
              style={styles.textInput}
              value={formNotes}
              onChangeText={setFormNotes}
              multiline
              placeholder="备注信息"
            />
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveBtnText}>保存修改</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text style={styles.sectionTitle}>描述</Text>
            <Text style={styles.descText}>{task.description}</Text>
            {task.notes ? (
              <>
                <Text style={styles.sectionTitle}>备注</Text>
                <Text style={styles.descText}>{task.notes}</Text>
              </>
            ) : null}
          </>
        )}
      </View>

      {/* Info Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>基本信息</Text>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>开发人员</Text>
          <Text style={styles.infoValue}>{task.developer}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>所属系统</Text>
          <Text style={styles.infoValue}>{task.system}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>模块</Text>
          <Text style={styles.infoValue}>{task.module}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>项目</Text>
          <Text style={styles.infoValue}>{task.projectName || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>计划开始</Text>
          <Text style={styles.infoValue}>{task.plannedStartDate || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>计划完成</Text>
          <Text style={styles.infoValue}>{task.plannedEndDate || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>实际工时</Text>
          <Text style={styles.infoValue}>{task.actualHours}h</Text>
        </View>
        {tags.length > 0 && (
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>标签</Text>
            <Text style={styles.infoValue}>{tags.join(', ')}</Text>
          </View>
        )}
      </View>

      {/* Status Transition */}
      {transitions.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>状态流转</Text>
          <View style={styles.transitionRow}>
            {transitions.map(s => (
              <TouchableOpacity
                key={s}
                style={styles.transitionBtn}
                onPress={() => handleStatusChange(s)}
              >
                <Text style={styles.transitionBtnText}>{TASK_STATUS_LABELS[s as TaskStatus] || s}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Phases Timeline */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>阶段计划</Text>
        {phases.map((phase, index) => (
          <View key={phase.id} style={styles.phaseRow}>
            <View style={styles.phaseDot}>
              <View style={[styles.phaseDotInner, phase.actualDate && styles.phaseDotDone]} />
            </View>
            <View style={styles.phaseContent}>
              <Text style={styles.phaseLabel}>{PHASE_LABELS[phase.phase] || phase.phase}</Text>
              <Text style={styles.phaseDate}>
                {phase.actualDate ? `完成: ${phase.actualDate}` : `计划: ${phase.plannedDate || '-'}`}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Delete */}
      <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
        <Text style={styles.deleteBtnText}>删除任务</Text>
      </TouchableOpacity>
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
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  demandCode: { fontSize: 16, fontWeight: '700', color: '#1677ff', flex: 1 },
  editBtn: { fontSize: 14, color: '#1677ff', fontWeight: '600', paddingLeft: 12 },
  badgeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 4 },
  priorityBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 4 },
  badgeText: { fontSize: 12, color: '#fff', fontWeight: '600' },
  typeBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 4, backgroundColor: '#e6f7ff' },
  typeBadgeText: { fontSize: 12, color: '#1677ff', fontWeight: '500' },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: '#999', marginTop: 10, marginBottom: 4 },
  descText: { fontSize: 14, color: '#333', lineHeight: 22 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: '#1a1a1a', marginBottom: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#f0f0f0' },
  infoLabel: { fontSize: 13, color: '#999' },
  infoValue: { fontSize: 13, color: '#333', fontWeight: '500', maxWidth: '60%', textAlign: 'right' },
  transitionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  transitionBtn: {
    backgroundColor: '#e6f7ff',
    borderWidth: 1,
    borderColor: '#1677ff',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  transitionBtnText: { fontSize: 13, color: '#1677ff', fontWeight: '600' },
  phaseRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  phaseDot: { width: 20, alignItems: 'center', paddingTop: 4 },
  phaseDotInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#d9d9d9' },
  phaseDotDone: { backgroundColor: '#52c41a' },
  phaseContent: { flex: 1, marginLeft: 8 },
  phaseLabel: { fontSize: 14, color: '#333', fontWeight: '500' },
  phaseDate: { fontSize: 12, color: '#999', marginTop: 2 },
  textInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#333',
    minHeight: 60,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#666', marginBottom: 6 },
  saveBtn: { backgroundColor: '#1677ff', borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  saveBtnText: { fontSize: 15, color: '#fff', fontWeight: '600' },
  deleteBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ff4d4f',
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  deleteBtnText: { fontSize: 15, color: '#ff4d4f', fontWeight: '600' },
});
