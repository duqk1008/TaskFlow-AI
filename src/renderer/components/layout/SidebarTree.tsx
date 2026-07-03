import { useState, useEffect, useCallback } from 'react';
import { Tree, Spin, Empty } from 'antd';
import {
  FolderOutlined,
  ProjectOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { DataNode } from 'antd/es/tree';
import type { Portfolio } from '@shared/types/portfolio';
import type { Project } from '@shared/types/portfolio';
import { ipc } from '../../ipc';

interface TreeData extends DataNode {
  key: string;
  type: 'portfolio' | 'project';
}

export function SidebarTree() {
  const [treeData, setTreeData] = useState<TreeData[]>([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const fetchTreeData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch all portfolios
      const portResult = await ipc.invoke('portfolio:list');
      if (!portResult.success || !portResult.data) {
        setTreeData([]);
        return;
      }

      const portfolios = portResult.data as Portfolio[];

      // Fetch all projects
      const projResult = await ipc.invoke('project:list');
      const projects = (projResult.success && projResult.data ? projResult.data : []) as Project[];

      // Build tree: Portfolio → Project
      const tree: TreeData[] = portfolios.map((portfolio) => {
        const childProjects = projects.filter((p) => p.portfolioId === portfolio.id);
        return {
          key: `portfolio-${portfolio.id}`,
          title: portfolio.name,
          icon: <FolderOutlined />,
          type: 'portfolio',
          children: childProjects.map((project) => ({
            key: `project-${project.id}`,
            title: project.name,
            icon: <ProjectOutlined />,
            type: 'project',
            isLeaf: true,
          })),
        };
      });

      setTreeData(tree);
    } catch {
      setTreeData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTreeData();
  }, [fetchTreeData]);

  const onSelect = (selectedKeys: React.Key[]) => {
    if (selectedKeys.length === 0) return;
    const key = selectedKeys[0] as string;

    if (key.startsWith('portfolio-')) {
      const id = key.replace('portfolio-', '');
      navigate(`/portfolios/${id}`);
    } else if (key.startsWith('project-')) {
      const id = key.replace('project-', '');
      navigate(`/projects/${id}`);
    }
  };

  if (loading) {
    return <Spin size="small" style={{ display: 'block', margin: '16px auto' }} />;
  }

  if (treeData.length === 0) {
    return (
      <div style={{ padding: '16px 8px', textAlign: 'center' }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="暂无项目集"
          style={{ margin: 0 }}
        />
      </div>
    );
  }

  return (
    <div style={{ padding: '4px 0' }}>
      <Tree
        showIcon
        defaultExpandAll
        onSelect={onSelect}
        treeData={treeData}
        style={{ background: 'transparent' }}
      />
    </div>
  );
}
