import React from 'react';
import { Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import TaskListScreen from '../screens/tasks/TaskListScreen';
import TaskDetailScreen from '../screens/tasks/TaskDetailScreen';
import PersonalListScreen from '../screens/personal/PersonalListScreen';
import PersonalDetailScreen from '../screens/personal/PersonalDetailScreen';
import MeetingMinutesScreen from '../screens/meeting/MeetingMinutesScreen';
import SettingsScreen from '../screens/settings/SettingsScreen';
import NotificationsScreen from '../screens/settings/NotificationsScreen';

export type TaskStackParamList = {
  TaskList: undefined;
  TaskDetail: { taskId: string };
};

export type PersonalStackParamList = {
  PersonalList: undefined;
  PersonalDetail: { taskId: string };
};

export type MeetingStackParamList = {
  MeetingList: undefined;
  MeetingDetail: { meetingId: string };
};

export type SettingsStackParamList = {
  SettingsMain: undefined;
  Notifications: undefined;
};

const TaskStack = createNativeStackNavigator<TaskStackParamList>();
const PersonalStack = createNativeStackNavigator<PersonalStackParamList>();
const MeetingStack = createNativeStackNavigator<MeetingStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();
const Tab = createBottomTabNavigator();

function TasksStackScreen() {
  return (
    <TaskStack.Navigator screenOptions={{ headerShown: false }}>
      <TaskStack.Screen name="TaskList" component={TaskListScreen} />
      <TaskStack.Screen
        name="TaskDetail"
        component={TaskDetailScreen}
        options={{ headerShown: true, title: '任务详情', headerBackTitle: '返回' }}
      />
    </TaskStack.Navigator>
  );
}

function PersonalStackScreen() {
  return (
    <PersonalStack.Navigator screenOptions={{ headerShown: false }}>
      <PersonalStack.Screen name="PersonalList" component={PersonalListScreen} />
      <PersonalStack.Screen
        name="PersonalDetail"
        component={PersonalDetailScreen}
        options={{ headerShown: true, title: '任务详情', headerBackTitle: '返回' }}
      />
    </PersonalStack.Navigator>
  );
}

function MeetingStackScreen() {
  return (
    <MeetingStack.Navigator screenOptions={{ headerShown: false }}>
      <MeetingStack.Screen name="MeetingList" component={MeetingMinutesScreen} />
      <MeetingStack.Screen
        name="MeetingDetail"
        component={MeetingMinutesScreen}
        options={{ headerShown: true, title: '会议详情', headerBackTitle: '返回' }}
      />
    </MeetingStack.Navigator>
  );
}

function SettingsStackScreen() {
  return (
    <SettingsStack.Navigator screenOptions={{ headerShown: false }}>
      <SettingsStack.Screen name="SettingsMain" component={SettingsScreen} />
      <SettingsStack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ headerShown: true, title: '通知消息', headerBackTitle: '返回' }}
      />
    </SettingsStack.Navigator>
  );
}

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  const icons: Record<string, string> = {
    tasks: '📋',
    personal: '📝',
    meeting: '📅',
    settings: '⚙️',
  };
  return (
    <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>
      {icons[label] || '📄'}
    </Text>
  );
}

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#1677ff',
          tabBarInactiveTintColor: '#8c8c8c',
          tabBarStyle: {
            paddingBottom: 4,
            height: 56,
          },
          tabBarLabelStyle: {
            fontSize: 10,
          },
        }}
      >
        <Tab.Screen
          name="Tasks"
          component={TasksStackScreen}
          options={{
            tabBarLabel: '任务中心',
            tabBarIcon: ({ focused }) => <TabIcon label="tasks" focused={focused} />,
          }}
        />
        <Tab.Screen
          name="Personal"
          component={PersonalStackScreen}
          options={{
            tabBarLabel: '个人任务',
            tabBarIcon: ({ focused }) => <TabIcon label="personal" focused={focused} />,
          }}
        />
        <Tab.Screen
          name="Meeting"
          component={MeetingStackScreen}
          options={{
            tabBarLabel: '会议纪要',
            tabBarIcon: ({ focused }) => <TabIcon label="meeting" focused={focused} />,
          }}
        />
        <Tab.Screen
          name="Settings"
          component={SettingsStackScreen}
          options={{
            tabBarLabel: '设置',
            tabBarIcon: ({ focused }) => <TabIcon label="settings" focused={focused} />,
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
