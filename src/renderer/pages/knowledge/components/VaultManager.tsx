/**
 * TaskFlow — Vault Manager Component
 *
 * Obsidian vault management: list vaults, add/remove, scan, browse files.
 * Designed to fit inside the KnowledgeBasePage left sidebar.
 */

import { useEffect, useCallback, useState } from 'react';
import {
  Input, Button, List, Spin, Empty, message, Modal, Tooltip, Badge,
  Typography, Space, Tag,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, ReloadOutlined,
  FolderOpenOutlined, SyncOutlined, SearchOutlined,
  BookOutlined, ArrowLeftOutlined, FileOutlined,
} from '@ant-design/icons';
import { ipc } from '../../../ipc';
import { useVaultStore } from '../../../stores/vault.store';
import type { VaultConfig, VaultFile } from '@shared/ipc/types';

const { Text, Title } = Typography;

// ============================================================
// Add Vault Modal
// ============================================================

function AddVaultModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (vault: VaultConfig) => void }) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAdd = async () => {
    if (!name.trim()) { message.warning('请输入仓库名称'); return; }
    if (!path.trim()) { message.warning('请输入仓库路径'); return; }
    setSubmitting(true);
    try {
      const result = await ipc.invoke('vault:add', { name: name.trim(), path: path.trim() });
      if (result.success && result.data) {
        message.success(`仓库 "${result.data.name}" 已添加`);
        onAdded(result.data);
        setName('');
        setPath('');
        onClose();
      } else {
        message.error(result.error || '添加失败');
      }
    } catch (e: any) {
      message.error(e.message || '添加失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectFolder = async () => {
    try {
      const filePath = await ipc.invokeRaw('app:selectFile') as string | null;
      if (filePath) {
        setPath(filePath);
        if (!name.trim()) {
          // Auto-name from folder name
          const segments = filePath.replace(/\\/g, '/').split('/').filter(Boolean);
          setName(segments[segments.length - 1] || 'My Vault');
        }
      }
    } catch { /* user cancelled */ }
  };

  return (
    <Modal
      title="添加 Obsidian 仓库"
      open={open}
      onCancel={onClose}
      onOk={handleAdd}
      confirmLoading={submitting}
      okText="添加"
      cancelText="取消"
      destroyOnClose
    >
      <Space direction="vertical" style={{ width: '100%' }} size={12}>
        <div>
          <Text style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>仓库名称</Text>
          <Input
            placeholder="例如：我的知识库"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onPressEnter={handleAdd}
          />
        </div>
        <div>
          <Text style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>仓库路径</Text>
          <Input.Search
            placeholder="/Users/.../obsidian-vault"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            onSearch={handleSelectFolder}
            enterButton="选择文件夹"
          />
        </div>
      </Space>
    </Modal>
  );
}

// ============================================================
// Vault List Panel
// ============================================================

function VaultListPanel({ onScan }: { onScan: (id: string) => void }) {
  const { vaults, selectedVaultId, selectVault, removeVaultFromStore, setVaults } = useVaultStore();
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const loadVaults = useCallback(async () => {
    setLoading(true);
    try {
      const result = await ipc.invoke('vault:list');
      if (result.success && result.data) {
        setVaults(result.data);
      }
    } catch (e: any) {
      console.error('[Vault] Failed to load vaults:', e);
    } finally {
      setLoading(false);
    }
  }, [setVaults]);

  useEffect(() => { loadVaults(); }, [loadVaults]);

  const handleRemove = async (id: string, name: string) => {
    Modal.confirm({
      title: `移除仓库 "${name}"？`,
      content: '仅移除仓库配置，不会删除本地文件。缓存的文件内容将被清除。',
      okText: '移除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          const result = await ipc.invoke('vault:remove', id);
          if (result.success) {
            removeVaultFromStore(id);
            message.success('仓库已移除');
          } else {
            message.error(result.error || '移除失败');
          }
        } catch (e: any) {
          message.error(e.message || '移除失败');
        }
      },
    });
  };

  // Listen for scan completion to refresh vaults
  useEffect(() => {
    const handler = () => loadVaults();
    window.addEventListener('vault-scanned', handler);
    return () => window.removeEventListener('vault-scanned', handler);
  }, [loadVaults]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <Text strong style={{ fontSize: 13, color: 'var(--text-secondary, #666)' }}>Obsidian 仓库</Text>
        <Space size={4}>
          <Tooltip title="刷新列表">
            <Button size="small" type="text" icon={<ReloadOutlined />} onClick={loadVaults} loading={loading} />
          </Tooltip>
          <Tooltip title="添加仓库">
            <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setAddOpen(true)} />
          </Tooltip>
        </Space>
      </div>

      {vaults.length === 0 ? (
        <Empty
          description="暂无仓库"
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          style={{ margin: '24px 0' }}
        >
          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setAddOpen(true)}>
            添加仓库
          </Button>
        </Empty>
      ) : (
        <List<VaultConfig>
          size="small"
          dataSource={vaults}
          loading={loading}
          renderItem={(vault) => (
            <List.Item
              style={{
                cursor: 'pointer',
                padding: '8px 12px',
                borderRadius: 6,
                background: selectedVaultId === vault.id ? 'var(--bg-active, #e6f4ff)' : 'transparent',
                transition: 'all 0.2s',
              }}
              onClick={() => {
                selectVault(vault.id);
                onScan(vault.id);
              }}
              actions={[
                <Tooltip key="remove" title="移除仓库">
                  <Button size="small" type="text" danger icon={<DeleteOutlined />}
                    onClick={(e) => { e.stopPropagation(); handleRemove(vault.id, vault.name); }} />
                </Tooltip>,
              ]}
            >
              <List.Item.Meta
                avatar={<BookOutlined style={{ fontSize: 18, color: '#7c3aed' }} />}
                title={
                  <Space size={4}>
                    <Text style={{ fontSize: 13, fontWeight: 500 }}>{vault.name}</Text>
                    {vault.lastSyncAt ? (
                      <Tag color="green" style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>已同步</Tag>
                    ) : (
                      <Tag color="orange" style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>未扫描</Tag>
                    )}
                  </Space>
                }
                description={
                  <Text type="secondary" style={{ fontSize: 11, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>
                    {vault.path}
                  </Text>
                }
              />
            </List.Item>
          )}
        />
      )}

      <AddVaultModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={(vault) => {
          useVaultStore.getState().addVaultToStore(vault);
        }}
      />
    </div>
  );
}

// ============================================================
// File Browser Panel
// ============================================================

function FileBrowserPanel({ vaultId, vaultName }: { vaultId: string; vaultName: string }) {
  const {
    files, setFiles, selectedFileId, selectFile, setSelectedFile,
    scanQuery, setScanQuery, isLoading, setLoading,
    selectVault, setViewMode, setSelectedFile: resetFile,
    removeVaultFromStore,
  } = useVaultStore();

  const [scanning, setScanning] = useState(false);

  const loadFiles = useCallback(async (id: string, query?: string) => {
    setLoading(true);
    try {
      const result = await ipc.invoke('vault:listFiles', id, query || undefined);
      if (result.success && result.data) {
        setFiles(result.data);
      }
    } catch (e: any) {
      console.error('[Vault] Failed to load files:', e);
    } finally {
      setLoading(false);
    }
  }, [setFiles, setLoading]);

  useEffect(() => {
    if (vaultId) loadFiles(vaultId);
  }, [vaultId, loadFiles]);

  const handleScan = async () => {
    setScanning(true);
    try {
      const result = await ipc.invoke('vault:scan', vaultId);
      if (result.success) {
        message.success(`扫描完成：${result.data?.filesAdded || 0} 个文件`);
        loadFiles(vaultId);
        // Refresh vault list in background
        window.dispatchEvent(new CustomEvent('vault-scanned'));
      } else {
        message.error(result.error || '扫描失败');
      }
    } catch (e: any) {
      message.error(e.message || '扫描失败');
    } finally {
      setScanning(false);
    }
  };

  const handleSync = async () => {
    setScanning(true);
    try {
      const result = await ipc.invoke('vault:sync', vaultId);
      if (result.success) {
        const { added, updated, removed } = result.data || { added: 0, updated: 0, removed: 0 };
        message.success(`同步完成：+${added} ~${updated} -${removed}`);
        loadFiles(vaultId);
        window.dispatchEvent(new CustomEvent('vault-scanned'));
      } else {
        message.error(result.error || '同步失败');
      }
    } catch (e: any) {
      message.error(e.message || '同步失败');
    } finally {
      setScanning(false);
    }
  };

  const handleSelectFile = async (file: VaultFile) => {
    selectFile(file.id);
    setSelectedFile(file);
    setViewMode('view');
  };

  const handleSearch = (value: string) => {
    setScanQuery(value);
    loadFiles(vaultId, value || undefined);
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12, gap: 8 }}>
        <Button size="small" type="text" icon={<ArrowLeftOutlined />}
          onClick={() => {
            selectVault(null);
            resetFile(null);
            setViewMode('list');
          }}
          title="返回仓库列表"
        />
        <Text strong style={{ fontSize: 13, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {vaultName}
        </Text>
        <Tooltip title="增量同步">
          <Button size="small" icon={<SyncOutlined />} loading={scanning} onClick={handleSync} />
        </Tooltip>
        <Tooltip title="全量扫描">
          <Button size="small" icon={<ReloadOutlined />} loading={scanning} onClick={handleScan} />
        </Tooltip>
      </div>

      {/* Search */}
      <Input.Search
        placeholder="搜索文件..."
        allowClear
        value={scanQuery}
        onChange={(e) => handleSearch(e.target.value)}
        onSearch={handleSearch}
        style={{ marginBottom: 12 }}
        size="small"
      />

      {/* File list */}
      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 24 }}><Spin size="small" /></div>
      ) : files.length === 0 ? (
        <Empty description={scanQuery ? '未找到匹配文件' : '暂无文件，请先扫描仓库'} image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ margin: '24px 0' }}>
          <Button size="small" type="primary" icon={<ReloadOutlined />} onClick={handleScan} loading={scanning}>
            扫描仓库
          </Button>
        </Empty>
      ) : (
        <List<VaultFile>
          size="small"
          dataSource={files}
          loading={isLoading}
          renderItem={(file) => (
            <List.Item
              style={{
                cursor: 'pointer',
                padding: '6px 8px',
                borderRadius: 4,
                background: selectedFileId === file.id ? 'var(--bg-active, #e6f4ff)' : 'transparent',
              }}
              onClick={() => handleSelectFile(file)}
            >
              <Space size={8}>
                <FileOutlined style={{ color: '#8b5cf6', fontSize: 14 }} />
                <div style={{ overflow: 'hidden' }}>
                  <Text style={{ fontSize: 12, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>
                    {file.title || file.relativePath}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 10 }}>
                    {file.relativePath}
                  </Text>
                </div>
              </Space>
            </List.Item>
          )}
          style={{ maxHeight: 'calc(100vh - 300px)', overflow: 'auto' }}
        />
      )}
    </div>
  );
}

// ============================================================
// Vault Manager (exported — entry point)
// ============================================================

export function VaultManager() {
  const { vaults, selectedVaultId } = useVaultStore();
  const vault = vaults.find((v) => v.id === selectedVaultId);

  return (
    <div style={{ padding: '16px 12px' }}>
      {selectedVaultId && vault ? (
        <FileBrowserPanel vaultId={selectedVaultId} vaultName={vault.name} />
      ) : (
        <VaultListPanel onScan={() => {}} />
      )}
    </div>
  );
}
