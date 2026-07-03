import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { queryAll, execute, generateId } from '../../database/database';

type MeetingRow = {
  id: string;
  title: string;
  meeting_date: string;
  meeting_time: string | null;
  meeting_location: string | null;
  host: string | null;
  attendees: string | null;
  project_id: string | null;
  content: string | null;
  created_at: string;
};

export default function MeetingMinutesScreen() {
  const [meetings, setMeetings] = useState<MeetingRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [form, setForm] = useState({
    title: '',
    meetingDate: new Date().toISOString().slice(0, 10),
    meetingTime: '',
    meetingLocation: '',
    host: '',
    attendees: '',
    content: '',
  });

  const loadMeetings = useCallback(async () => {
    try {
      let rows: MeetingRow[];
      if (searchText.trim()) {
        const like = `%${searchText.trim()}%`;
        rows = await queryAll<MeetingRow>(
          'SELECT * FROM meeting_minutes WHERE title LIKE ? OR content LIKE ? ORDER BY meeting_date DESC LIMIT 100',
          [like, like]
        );
      } else {
        rows = await queryAll<MeetingRow>('SELECT * FROM meeting_minutes ORDER BY meeting_date DESC LIMIT 100');
      }
      setMeetings(rows);
    } catch (e) {
      console.warn('[Meeting] load error:', e);
      setMeetings([]);
    }
  }, [searchText]);

  useFocusEffect(
    useCallback(() => {
      loadMeetings();
    }, [loadMeetings])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadMeetings();
    setTimeout(() => setRefreshing(false), 300);
  }, [loadMeetings]);

  const handleCreate = () => {
    if (!form.title.trim()) {
      Alert.alert('提示', '请输入会议主题');
      return;
    }
    try {
      const now = new Date().toISOString();
      execute(
        `INSERT INTO meeting_minutes (id, title, meeting_date, meeting_time, meeting_location, host, attendees, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId(),
          form.title.trim(),
          form.meetingDate,
          form.meetingTime || null,
          form.meetingLocation || null,
          form.host || null,
          form.attendees || null,
          form.content || null,
          now,
          now,
        ]
      );
      setModalVisible(false);
      setForm({
        title: '',
        meetingDate: new Date().toISOString().slice(0, 10),
        meetingTime: '',
        meetingLocation: '',
        host: '',
        attendees: '',
        content: '',
      });
      loadMeetings();
    } catch (e: any) {
      Alert.alert('创建失败', e?.message || '未知错误');
    }
  };

  const handleDelete = (id: string) => {
    Alert.alert('确认删除', '删除后不可恢复，确定要删除吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          try {
            execute('DELETE FROM meeting_minutes WHERE id = ?', [id]);
            loadMeetings();
          } catch (e: any) {
            Alert.alert('删除失败', e?.message || '未知错误');
          }
        },
      },
    ]);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const renderItem = ({ item }: { item: MeetingRow }) => (
    <TouchableOpacity
      style={styles.card}
      onLongPress={() => handleDelete(item.id)}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          📅 {item.title}
        </Text>
        <Text style={styles.cardDate}>{formatDate(item.meeting_date)}</Text>
      </View>
      <View style={styles.cardBody}>
        {item.meeting_location ? (
          <Text style={styles.cardMeta}>📍 {item.meeting_location}</Text>
        ) : null}
        {item.host ? (
          <Text style={styles.cardMeta}>👤 主持人: {item.host}</Text>
        ) : null}
        {item.content ? (
          <Text style={styles.cardContent} numberOfLines={2}>
            {item.content}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>会议纪要</Text>
        <Text style={styles.headerSubtitle}>共 {meetings.length} 条</Text>
      </View>

      {/* Search */}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="搜索会议主题..."
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={loadMeetings}
          returnKeyType="search"
        />
      </View>

      {/* List */}
      {meetings.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📅</Text>
          <Text style={styles.emptyText}>暂无会议纪要</Text>
          <Text style={styles.emptyHint}>点击下方按钮创建会议</Text>
        </View>
      ) : (
        <FlatList
          data={meetings}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      )}

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)} activeOpacity={0.8}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* Create Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>新建会议纪要</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>会议主题 *</Text>
              <TextInput
                style={styles.input}
                placeholder="输入会议主题"
                value={form.title}
                onChangeText={(v) => setForm((p) => ({ ...p, title: v }))}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>会议日期</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                value={form.meetingDate}
                onChangeText={(v) => setForm((p) => ({ ...p, meetingDate: v }))}
              />
            </View>

            <View style={styles.formRow}>
              <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.label}>时间</Text>
                <TextInput
                  style={styles.input}
                  placeholder="如 14:00-16:00"
                  value={form.meetingTime}
                  onChangeText={(v) => setForm((p) => ({ ...p, meetingTime: v }))}
                />
              </View>
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>地点</Text>
                <TextInput
                  style={styles.input}
                  placeholder="会议室/线上"
                  value={form.meetingLocation}
                  onChangeText={(v) => setForm((p) => ({ ...p, meetingLocation: v }))}
                />
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>主持人</Text>
              <TextInput
                style={styles.input}
                placeholder="主持人姓名"
                value={form.host}
                onChangeText={(v) => setForm((p) => ({ ...p, host: v }))}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>参会人员</Text>
              <TextInput
                style={styles.input}
                placeholder="姓名1, 姓名2, ..."
                value={form.attendees}
                onChangeText={(v) => setForm((p) => ({ ...p, attendees: v }))}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>会议内容</Text>
              <TextInput
                style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
                placeholder="会议内容摘要..."
                multiline
                value={form.content}
                onChangeText={(v) => setForm((p) => ({ ...p, content: v }))}
              />
            </View>

            <TouchableOpacity style={styles.createBtn} onPress={handleCreate} activeOpacity={0.8}>
              <Text style={styles.createBtnText}>创建会议纪要</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  header: {
    backgroundColor: '#1677ff',
    paddingTop: Platform.OS === 'ios' ? 50 : 36,
    paddingBottom: 16,
    paddingHorizontal: 20,
  },
  headerTitle: { fontSize: 24, fontWeight: '700', color: '#fff' },
  headerSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 4 },
  searchRow: { padding: 12, paddingBottom: 4 },
  searchInput: {
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  listContent: { padding: 12, paddingBottom: 100 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#eee',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: '#1a1a1a', flex: 1, marginRight: 8 },
  cardDate: { fontSize: 12, color: '#8c8c8c' },
  cardBody: {},
  cardMeta: { fontSize: 13, color: '#595959', marginBottom: 2 },
  cardContent: { fontSize: 13, color: '#8c8c8c', marginTop: 6, lineHeight: 18 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingBottom: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 16, color: '#595959', marginBottom: 4 },
  emptyHint: { fontSize: 13, color: '#8c8c8c' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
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
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#1a1a1a' },
  modalClose: { fontSize: 20, color: '#8c8c8c', padding: 4 },
  formGroup: { marginBottom: 12 },
  formRow: { flexDirection: 'row' },
  label: { fontSize: 13, fontWeight: '600', color: '#595959', marginBottom: 6 },
  input: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  createBtn: {
    backgroundColor: '#1677ff',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  createBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
});
