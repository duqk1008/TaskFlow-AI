import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card, Typography, Table, Button, Space, Tag, Modal, Form, Input, Select,
  message, Popconfirm, Badge, Input as AntInput,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, UserOutlined, LockOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import type { UserSafe } from '@shared/types/user';
import type { UserRole } from '@shared/types/common';
import { USER_ROLE_LABELS } from '@shared/types/common';
import { ipc } from '../../ipc';
import { useAuthStore } from '../../stores/auth.store';

const { Title } = Typography;

const ROLE_COLORS: Record<UserRole, string> = {
  system_admin: 'red',
  project_manager: 'blue',
  user: 'green',
};

export function AdminUsersPage() {
  const [users, setUsers] = useState<UserSafe[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<UserSafe | null>(null);
  const [form] = Form.useForm();
  const currentUser = useAuthStore((s) => s.user);

  // Search & filter
  const [searchText, setSearchText] = useState('');
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);

  // Pagination
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const result = await ipc.invoke('user:list');
      if (result.success && result.data) {
        setUsers(result.data);
      }
    } catch {
      message.error('加载用户列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  // Client-side filtering
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (searchText && !u.username.toLowerCase().includes(searchText.toLowerCase()) &&
          !u.displayName?.toLowerCase().includes(searchText.toLowerCase())) {
        return false;
      }
      if (roleFilter && u.role !== roleFilter) return false;
      if (statusFilter && u.status !== statusFilter) return false;
      return true;
    });
  }, [users, searchText, roleFilter, statusFilter]);

  // Paginated data
  const paginatedUsers = useMemo(() => {
    const start = (pagination.current - 1) * pagination.pageSize;
    return filteredUsers.slice(start, start + pagination.pageSize);
  }, [filteredUsers, pagination]);

  const handleCreate = () => {
    setEditingUser(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (user: UserSafe) => {
    setEditingUser(user);
    form.setFieldsValue({ displayName: user.displayName, username: user.username, role: user.role });
    setModalVisible(true);
  };

  const handleDelete = async (id: string) => {
    try {
      const result = await ipc.invoke('user:delete', id);
      if (result.success) { message.success('用户已删除'); fetchUsers(); }
      else { message.error(result.error || '删除失败'); }
    } catch { message.error('删除用户失败'); }
  };

  const handleToggleStatus = async (user: UserSafe) => {
    const newStatus = user.status === 'active' ? 'disabled' : 'active';
    try {
      const result = await ipc.invoke('user:update', user.id, { status: newStatus });
      if (result.success) { message.success(`用户已${newStatus === 'active' ? '启用' : '禁用'}`); fetchUsers(); }
      else { message.error(result.error || '操作失败'); }
    } catch { message.error('操作失败'); }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editingUser) {
        const result = await ipc.invoke('user:update', editingUser.id, {
          displayName: values.displayName, role: values.role,
        });
        if (result.success) { message.success('用户已更新'); setModalVisible(false); fetchUsers(); }
        else { message.error(result.error || '更新失败'); }
      } else {
        const result = await ipc.invoke('user:create', {
          username: values.username, password: values.password,
          displayName: values.displayName, role: values.role,
          projectIds: [], status: 'active' as const,
        });
        if (result.success) { message.success('用户创建成功'); setModalVisible(false); fetchUsers(); }
        else { message.error(result.error || '创建失败'); }
      }
    } catch { /* validation */ }
  };

  const columns = [
    { title: '用户名', dataIndex: 'username', key: 'username', render: (text: string) => <strong>{text}</strong> },
    { title: '显示名称', dataIndex: 'displayName', key: 'displayName' },
    {
      title: '角色', dataIndex: 'role', key: 'role',
      render: (role: UserRole) => <Tag color={ROLE_COLORS[role]}>{USER_ROLE_LABELS[role]}</Tag>,
    },
    {
      title: '状态', dataIndex: 'status', key: 'status',
      render: (status: string) => <Badge status={status === 'active' ? 'success' : 'default'} text={status === 'active' ? '活跃' : '已禁用'} />,
    },
    {
      title: '最后登录', dataIndex: 'lastLoginAt', key: 'lastLoginAt',
      render: (val?: string) => (val ? new Date(val).toLocaleString('zh-CN') : '从未登录'),
    },
    {
      title: '操作', key: 'actions', width: 200,
      render: (_: unknown, record: UserSafe) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>编辑</Button>
          <Button type="link" onClick={() => handleToggleStatus(record)}>
            {record.status === 'active' ? '禁用' : '启用'}
          </Button>
          {record.id !== currentUser?.id && (
            <Popconfirm title="确定要删除此用户吗？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
              <Button type="link" danger icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>用户管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>新建用户</Button>
      </div>

      {/* Search & Filter Bar */}
      <Card style={{ marginBottom: 16 }} size="small" styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap>
          <AntInput
            prefix={<SearchOutlined />}
            placeholder="搜索用户名/显示名称..."
            value={searchText}
            onChange={(e) => { setSearchText(e.target.value); setPagination({ ...pagination, current: 1 }); }}
            style={{ width: 240 }}
            allowClear
          />
          <Select
            placeholder="角色筛选"
            value={roleFilter}
            onChange={(v) => { setRoleFilter(v); setPagination({ ...pagination, current: 1 }); }}
            style={{ width: 140 }}
            allowClear
          >
            {Object.entries(USER_ROLE_LABELS).map(([v, l]) => (
              <Select.Option key={v} value={v}>{l}</Select.Option>
            ))}
          </Select>
          <Select
            placeholder="状态筛选"
            value={statusFilter}
            onChange={(v) => { setStatusFilter(v); setPagination({ ...pagination, current: 1 }); }}
            style={{ width: 120 }}
            allowClear
          >
            <Select.Option value="active">活跃</Select.Option>
            <Select.Option value="disabled">已禁用</Select.Option>
          </Select>
          <Tag style={{ marginLeft: 'auto' }}>共 {filteredUsers.length} 人</Tag>
        </Space>
      </Card>

      <Card>
        <Table
          columns={columns}
          dataSource={paginatedUsers}
          rowKey="id"
          loading={loading}
          size="small"
          scroll={{ y: 400 }}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            total: filteredUsers.length,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            showTotal: (total) => `共 ${total} 条`,
            onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
          }}
        />
      </Card>

      <Modal title={editingUser ? '编辑用户' : '新建用户'} open={modalVisible}
        onOk={handleSubmit} onCancel={() => setModalVisible(false)}
        okText={editingUser ? '保存' : '创建'} cancelText="取消" destroyOnClose>
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="displayName" label="显示名称" rules={[{ required: true, message: '请输入显示名称' }]}>
            <Input prefix={<UserOutlined />} placeholder="如：张三" />
          </Form.Item>
          {!editingUser && (
            <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
              <Input prefix={<UserOutlined />} placeholder="登录用户名" />
            </Form.Item>
          )}
          {!editingUser && (
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }, { min: 6, message: '密码至少6位' }]}>
              <Input.Password prefix={<LockOutlined />} placeholder="密码（至少6位）" />
            </Form.Item>
          )}
          <Form.Item name="role" label="角色" rules={[{ required: true, message: '请选择角色' }]}>
            <Select placeholder="选择角色">
              <Select.Option value="system_admin">系统管理员</Select.Option>
              <Select.Option value="project_manager">项目经理</Select.Option>
              <Select.Option value="user">普通用户</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
