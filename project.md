# TaskFlow-AI 项目计划

## 项目概述

TaskFlow-AI 是一款智能任务管理桌面应用，基于 Electron + React + TypeScript 构建，支持项目集-项目-任务三级组织、全生命周期管理、AI 智能体、个人任务、知识库、看板、智能预警与数据可视化。

- **当前版本**: v2.0.1
- **技术栈**: Electron 31 + React 18 + TypeScript 5 + Vite + sql.js + Ant Design 5 + ECharts 5
- **构建工具**: electron-builder (DMG/ZIP for macOS x64)
- **AI 提供商**: DeepSeek（通过环境变量 `TASKFLOW_DEEPSEEK_KEY` 配置）

---

## 核心功能模块

### 1. 任务管理
- 项目集 → 项目 → 任务三级组织结构
- 任务状态流转：待办 → 进行中 → 审核 → 完成
- 任务优先级、截止日期、标签分类
- 看板视图（Kanban）拖拽管理
- 列表视图支持筛选和排序

### 2. 工作台（Dashboard）
- 数据概览：任务统计、完成率、各状态分布
- 图表可视化：饼图、柱状图、趋势线、甘特图
- **近期操作记录：默认隐藏**，右上角「显示操作记录」按钮控制展开/收起
- 数据分析页：`cc` 变量作用域修复（`buildGanttOption` 外部函数需传入 `cc` 参数）

### 3. AI 智能助手
- 基于 DeepSeek API 的智能对话
- 支持 `/skillname` 快捷命令调用技能
- 技能管理页面：查看、启用/禁用、上传/导出/新建技能

### 4. 知识库
- **内部知识库**：页面内编辑，支持 Markdown 内容
- **Obsidian 仓库管理**（新增）：
  - 支持关联本地 Obsidian Vault 文件夹
  - 全量扫描 + 增量同步 `.md` 文件
  - YAML frontmatter 解析（title/tags/aliases）
  - 文件列表浏览 + 内容查看
  - 跨仓库全文搜索
- 视图切换：顶部 `Segmented` 组件切换「知识库」/「Obsidian」

### 5. 会议纪要
- 录音功能（浏览器 MediaRecorder API）
- **FunASR 语音转录**：
  - 接入阿里 FunASR 开源模型（paraformer-zh）
  - 服务端自动 WebM → WAV 格式转换（ffmpeg）
  - 支持配置 FunASR 服务器地址（默认 `localhost:8080`）
  - 转录结果自动填入会议内容

### 6. 数据分析
- ECharts 图表：饼图、柱状图、折线图、甘特图
- 支持数据导入和可视化

### 7. 设置
- AI 配置：DeepSeek API Key 管理
- 应用设置：主题、语言、通知等
- 关于页面：版本号、作者、技术栈信息

---

## 技术架构

### 目录结构

```
taskflow/
├── src/
│   ├── main/                    # Electron 主进程
│   │   ├── index.ts             # 主进程入口
│   │   ├── database/            # SQL.js 数据库
│   │   ├── services/            # 服务层
│   │   │   ├── meeting.service.ts   # 会议纪要服务
│   │   │   ├── skill.service.ts     # 技能管理服务
│   │   │   ├── vault.service.ts     # Obsidian vault 服务
│   │   │   └── ...
│   │   ├── ipc/                 # IPC 通道注册
│   │   └── preload.ts           # 预加载脚本（白名单）
│   ├── renderer/                # Electron 渲染进程（React）
│   │   ├── App.tsx              # 应用根组件（InputContextMenuProvider 包裹）
│   │   ├── pages/               # 页面组件
│   │   │   ├── knowledge/       # 知识库页面 + 子组件
│   │   │   ├── meeting/         # 会议纪要页面
│   │   │   ├── settings/        # 设置页面
│   │   │   └── ...
│   │   ├── components/          # 公共组件
│   │   │   └── common/          # 通用组件
│   │   │       └── InputContextMenu.tsx  # 全局右键菜单
│   │   └── stores/              # Zustand 状态管理
│   │       └── vault.store.ts   # vault 状态
│   └── shared/ipc/              # 共享 IPC 类型定义
│       └── types.ts             # 所有接口 + 通道 schema
├── resources/                   # 应用图标等资源
├── release/                     # 打包输出（.gitignore 排除）
├── scripts/                     # 辅助脚本（FunASR 部署等）
├── tests/                       # 测试文件
├── electron-builder.yml         # 打包配置
├── package.json
└── tsconfig.json
```

### IPC 通道分类

| 前缀 | 用途 | 示例 |
|------|------|------|
| `ai:` | AI 对话/技能 | `ai:chat`, `ai:skills:list` |
| `meeting:` | 会议纪要 | `meeting:record`, `meeting:funasrTranscribe` |
| `knowledge:` | 知识库 | `knowledge:pages:list`, `knowledge:pages:search` |
| `vault:` | Obsidian 仓库 | `vault:list`, `vault:scan`, `vault:files:list` |
| `app:` | 应用级 | `app:selectFile`, `app:getVersion` |

### 数据库表（26 张）

| 编号 | 表名 | 用途 |
|------|------|------|
| 1-24 | 业务表 | 任务、项目、项目集、标签、操作日志等 |
| 25 | `kb_vaults` | Obsidian 仓库配置 |
| 26 | `kb_vault_files` | 仓库文件缓存（含 frontmatter） |

---

## 已知问题与修复记录

### v2.0.1 修复
| 问题 | 文件 | 原因 | 修复 |
|------|------|------|------|
| 设置页/登录页版本号显示 `v1.8.1` | `SettingsPage.tsx:814`, `LoginPage.tsx:407` | 硬编码版本号未同步 | 改为 `v2.0.1` |
| 输入框无右键菜单 | `InputContextMenu.tsx` 新建 | `Menu.setApplicationMenu(null)` 移除了原生菜单 | 全局注入右键菜单组件 |
| 快捷键不生效 | `InputContextMenu.tsx` | 同上 | 添加 `⌘C/V/X/A` 全局快捷键监听 |
| 数据分析页崩溃 `cc is not defined` | `AnalyticsPage.tsx` | `buildGanttOption` 外部函数无法访问组件内 `cc` | 将 `cc` 作为参数传入 |

### v2.0.0 新增
| 功能 | 文件 | 说明 |
|------|------|------|
| FunASR 转录 | `meeting.service.ts`, `MeetingMinutesPage.tsx` | 语音转文字，支持 WebM→WAV 自动转换 |
| Skill 系统 | `skill.service.ts`, `AIChatPanel.tsx` | 技能管理 + 6 个内置技能 + `/命令` 调用 |
| Obsidian 仓库 | `vault.service.ts`, `VaultManager.tsx`, `VaultFileViewer.tsx` | 关联本地 vault，扫描/同步/搜索 |
| 工作台操作记录 | `TaskListPage.tsx` | 默认隐藏，按钮控制显示 |

---

## 部署与打包

### 本地开发
```bash
pnpm install
pnpm dev          # 启动开发模式
```

### 打包 macOS Intel x64
```bash
pnpm package:mac:x64
# 产出: release/TaskFlow-AI-{version}-mac-x64.dmg
```

### FunASR 服务部署
```bash
docker run -d -p 8080:8080 --name funasr \
  registry.cn-hangzhou.aliyuncs.com/funasr_repo/funasr:server-cpu-0.1.0
```

### DeepSeek API 配置
通过环境变量 `TASKFLOW_DEEPSEEK_KEY` 或在应用设置页面配置。

---

## 技能系统

### 内置技能（6 个）
| 技能 | 命令 | 功能 |
|------|------|------|
| 智能总结 | `/summarize` / `/总结` | 结构化总结 |
| 翻译 | `/translate` / `/翻译` | 多语言翻译 |
| 头脑风暴 | `/brainstorm` / `/头脑风暴` | 创意生成 |
| 会议纪要 | `/meeting-minutes` / `/纪要` | 结构化纪要 |
| 撰写报告 | `/write-report` / `/报告` | 工作报告 |
| 任务拆解 | `/write-task` / `/拆解` | 需求拆解 |

### 自定义技能格式
支持 `.json` 和 `.md`（YAML frontmatter）上传导入。

---

## Git 仓库

- **远程仓库**: `github.com/duqk1008/TaskFlow-AI`
- **分支策略**: `main` 为主分支
- **release/ 目录**: 排除在 git 之外（DMG > 100MB）
