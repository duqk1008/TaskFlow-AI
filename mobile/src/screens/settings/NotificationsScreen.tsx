import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { queryAll, execute } from '../../database/database';

interface Notification {
  id: string;
  type: string;
  title: string;
  content: string;
  taskId?: string;
  isRead: number;
  createdAt: string;
}

const NOTIF_ICONS: Record<string, string> = {
  TASK_OVERDUE: '⚠️',
  STATUS_CHANGE: '🔄',
  COMMENT_ADDED: '💬',
  TASK_ASSIGNED: '📌',
  SYSTEM: '🔔',
};

export default function NotificationsScreen() {
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifs = useCallback(async () => {
    try {
      const rows = await queryAll<Notification>(
        'SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100',
      );
      setNotifs(rows);
    } catch (err) {
      console.error('[Notifications] Load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifs();
  }, [loadNotifs]);

  const markAsRead = async (id: string) => {
    try {
      await execute('UPDATE notifications SET is_read = 1 WHERE id = ?', [id]);
      setNotifs(prev =>
        prev.map(n => (n.id === id ? { ...n, isRead: 1 } : n)),
      );
    } catch (err) {
      console.error('[Notifications] Mark read error:', err);
    }
  };

  const renderNotif = ({ item }: { item: Notification }) => (
    <TouchableOpacity
      style={[styles.notifCard, item.isRead === 0 && styles.notifUnread]}
      onPress={() => {
        if (item.isRead === 0) markAsRead(item.id);
      }}
      activeOpacity={0.7}
    >
      <View style={styles.notifRow}>
        <Text style={styles.notifIcon}>{NOTIF_ICONS[item.type] || '🔔'}</Text>
        <View style={styles.notifContent}>
          <Text style={styles.notifTitle}>{item.title}</Text>
          <Text style={styles.notifBody} numberOfLines={2}>
            {item.content}
          </Text>
          <Text style={styles.notifTime}>
            {new Date(item.createdAt).toLocaleString('zh-CN')}
          </Text>
        </View>
        {item.isRead === 0 && <View style={styles.unreadDot} />}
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
      <FlatList
        data={notifs}
        keyExtractor={item => item.id}
        renderItem={renderNotif}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadNotifs(); }} colors={['#1677ff']} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>🔔</Text>
            <Text style={styles.emptyText}>暂无通知消息</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 16, paddingBottom: 32 },
  notifCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  notifUnread: { borderLeftWidth: 3, borderLeftColor: '#1677ff' },
  notifRow: { flexDirection: 'row', alignItems: 'flex-start' },
  notifIcon: { fontSize: 20, marginRight: 12, marginTop: 2 },
  notifContent: { flex: 1 },
  notifTitle: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', marginBottom: 4 },
  notifBody: { fontSize: 13, color: '#666', lineHeight: 19, marginBottom: 6 },
  notifTime: { fontSize: 11, color: '#bbb' },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#1677ff',
    marginLeft: 8,
    marginTop: 4,
  },
  emptyContainer: { alignItems: 'center', paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: '#999' },
});
