import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { SettingsStackParamList } from '../../navigation/AppNavigator';
import { getDb } from '../../database/database';

type Nav = NativeStackNavigationProp<SettingsStackParamList, 'SettingsMain'>;

export default function SettingsScreen() {
  const nav = useNavigation<Nav>();
  const [dbInfo, setDbInfo] = useState({ userCount: 0, taskCount: 0, personalCount: 0 });

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const d = getDb();
      const users = await d.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM users');
      const tasks = await d.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM tasks');
      const personal = await d.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM personal_tasks',
      );
      setDbInfo({
        userCount: users?.cnt ?? 0,
        taskCount: tasks?.cnt ?? 0,
        personalCount: personal?.cnt ?? 0,
      });
    } catch (err) {
      console.error('[Settings] Load stats error:', err);
    }
  };

  const handleClearData = () => {
    Alert.alert('确认清除', '清除所有业务数据（保留用户配置）？', [
      { text: '取消', style: 'cancel' },
      {
        text: '清除',
        style: 'destructive',
        onPress: async () => {
          try {
            const d = getDb();
            const tables = [
              'task_phases',
              'task_comments',
              'task_dependencies',
              'task_attachments',
              'checklist_items',
              'operation_history',
              'notifications',
              'personal_tasks',
              'tasks',
              'projects',
              'portfolios',
            ];
            for (const t of tables) {
              await d.runAsync(`DELETE FROM ${t}`);
            }
            Alert.alert('已清除', '所有业务数据已清除');
            await loadStats();
          } catch (err) {
            console.error('[Settings] Clear error:', err);
            Alert.alert('清除失败');
          }
        },
      },
    ]);
  };

  const handleAbout = () => {
    Alert.alert(
      '关于 TaskFlow',
      `TaskFlow 移动版 v1.0.0\n\n一款轻量级的项目任务管理器，支持资产管理平台全流程任务管理。\n\n作者: duqk\n邮箱: 411933120@qq.com\n\n基于 React Native + Expo 开发`,
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>设置</Text>
      </View>

      {/* User Info Card */}
      <View style={styles.card}>
        <View style={styles.avatarRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>A</Text>
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>系统管理员</Text>
            <Text style={styles.userRole}>admin · 系统管理员</Text>
          </View>
        </View>
      </View>

      {/* Menu Items */}
      <View style={styles.card}>
        <TouchableOpacity style={styles.menuItem} onPress={() => nav.navigate('Notifications')}>
          <Text style={styles.menuItemIcon}>🔔</Text>
          <Text style={styles.menuItemText}>通知消息</Text>
          <Text style={styles.menuArrow}>›</Text>
        </TouchableOpacity>

        <View style={styles.menuDivider} />

        <TouchableOpacity style={styles.menuItem} onPress={handleClearData}>
          <Text style={styles.menuItemIcon}>🗑️</Text>
          <Text style={[styles.menuItemText, { color: '#ff4d4f' }]}>清除所有数据</Text>
          <Text style={styles.menuArrow}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Database Info */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>数据库统计</Text>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>用户数</Text>
          <Text style={styles.statValue}>{dbInfo.userCount}</Text>
        </View>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>项目任务数</Text>
          <Text style={styles.statValue}>{dbInfo.taskCount}</Text>
        </View>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>个人任务数</Text>
          <Text style={styles.statValue}>{dbInfo.personalCount}</Text>
        </View>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>数据库引擎</Text>
          <Text style={styles.statValue}>SQLite (expo-sqlite)</Text>
        </View>
      </View>

      {/* About */}
      <View style={styles.card}>
        <TouchableOpacity style={styles.menuItem} onPress={handleAbout}>
          <Text style={styles.menuItemIcon}>ℹ️</Text>
          <Text style={styles.menuItemText}>关于 TaskFlow</Text>
          <Text style={styles.menuArrow}>›</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.versionText}>TaskFlow Mobile v1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  contentContainer: { paddingBottom: 40 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 16,
    backgroundColor: '#fff',
  },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#1a1a1a' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1677ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  avatarText: { fontSize: 20, color: '#fff', fontWeight: '700' },
  userInfo: { flex: 1 },
  userName: { fontSize: 16, fontWeight: '600', color: '#1a1a1a' },
  userRole: { fontSize: 13, color: '#999', marginTop: 2 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  menuItemIcon: { fontSize: 18, marginRight: 12 },
  menuItemText: { flex: 1, fontSize: 15, color: '#333' },
  menuArrow: { fontSize: 20, color: '#ccc', fontWeight: '300' },
  menuDivider: { height: StyleSheet.hairlineWidth, backgroundColor: '#f0f0f0', marginLeft: 30 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: '#1a1a1a', marginBottom: 12 },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f0f0f0',
  },
  statLabel: { fontSize: 13, color: '#999' },
  statValue: { fontSize: 13, color: '#333', fontWeight: '500' },
  versionText: { textAlign: 'center', fontSize: 12, color: '#bbb', marginTop: 16 },
});
