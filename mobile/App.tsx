import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { initializeApp } from './src/database/database';

type AppState = 'loading' | 'ready' | 'error';

export default function App() {
  const [state, setState] = useState<AppState>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    initApp();
  }, []);

  const initApp = async () => {
    try {
      await initializeApp();
      setState('ready');
    } catch (err: any) {
      console.error('[App] Init error:', err);
      setErrorMsg(err?.message || String(err));
      setState('error');
    }
  };

  if (state === 'loading') {
    return (
      <View style={styles.centerContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#fff" />
        <ActivityIndicator size="large" color="#1677ff" />
        <Text style={styles.loadingText}>TaskFlow 移动版</Text>
        <Text style={styles.loadingSubText}>正在初始化数据库...</Text>
      </View>
    );
  }

  if (state === 'error') {
    return (
      <View style={styles.centerContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#fff" />
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorTitle}>初始化失败</Text>
        <Text style={styles.errorText}>{errorMsg}</Text>
        <Text style={styles.retryBtn} onPress={initApp}>
          点击重试
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      <AppNavigator />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 32,
  },
  loadingText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
    marginTop: 24,
  },
  loadingSubText: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ff4d4f',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  retryBtn: {
    fontSize: 15,
    color: '#1677ff',
    fontWeight: '600',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#1677ff',
    borderRadius: 8,
    overflow: 'hidden',
  },
});
