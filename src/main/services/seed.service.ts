/**
 * Seed service — populates demo data on first run.
 * Uses sql.js wrapper API: db.prepare(sql).run(params) for mutations,
 * db.prepare(sql).get() or .all() for queries.
 *
 * IMPORTANT: INSERT column lists MUST match the actual schema in
 * EMBEDDED_MIGRATION_0000 (database/index.ts). The following tables
 * do NOT have created_at/updated_at: task_phases, operation_history,
 * personal_tasks.
 */
import { getSqlite } from '../database';
import { seedNotifications } from './notification.service';

function uid(): string {
  const hex = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) { s += '-'; continue; }
    if (i === 14) { s += '4'; continue; }
    if (i === 19) { s += hex[(Math.random() * 4 | 0) + 8]; continue; }
    s += hex[Math.random() * 16 | 0];
  }
  return s;
}

const NOW = new Date().toISOString();
const TODAY = NOW.slice(0, 10);
const TOMORROW = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const YESTERDAY = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const DAY3 = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
const DAY5AGO = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
const DAY10AGO = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
const DAY7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const DAY14 = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

export async function runSeed(): Promise<void> {
  const db = getSqlite();
  if (!db) {
    console.warn('[Seed] Database not ready, skipping seed');
    return;
  }

  // Check if data already exists
  const countRow = await db.prepare("SELECT COUNT(*) as c FROM portfolios").get();
  const existingCount = (countRow as any)?.c ?? 0;
  if (existingCount > 0) {
    console.log('[Seed] Data already exists, skipping');
    return;
  }

  console.log('[Seed] Populating demo data...');

  // sql.js handles each exec()/run() as its own transaction — no explicit BEGIN/COMMIT needed

  // ============================================================
  // PORTFOLIOS
  // ============================================================
  const p1Id = uid(); const p2Id = uid();

  await db.prepare(`INSERT INTO portfolios (id, name, description, manager, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run([p1Id, '资产管理平台2026', '资产管理平台年度升级项目集，涵盖固定资产折旧、资产盘点等核心模块优化升级', '张三', 'IN_PROGRESS', DAY5AGO, TODAY]);
  await db.prepare(`INSERT INTO portfolios (id, name, description, manager, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run([p2Id, '财务系统优化', '财务管理系统优化项目集，聚焦成本核算、预算管理等功能增强', '李四', 'PLANNING', DAY3, DAY3]);

  // ============================================================
  // PROJECTS
  // ============================================================
  const pr1Id = uid(); const pr2Id = uid(); const pr3Id = uid();

  await db.prepare(`INSERT INTO projects (id, portfolio_id, name, system, description, manager, status, planned_start_date, planned_end_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run([pr1Id, p1Id, '固定资产折旧升级', '资产管理平台', '升级固定资产折旧计算引擎，支持双倍余额递减法、年数总和法等高级折旧方法', '王五', 'IN_PROGRESS', DAY10AGO, DAY14, DAY10AGO, TODAY]);
  await db.prepare(`INSERT INTO projects (id, portfolio_id, name, system, description, manager, status, planned_start_date, planned_end_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run([pr2Id, p1Id, '资产盘点系统', '资产管理平台', '开发移动端资产盘点功能，支持RFID扫码盘点、盘点差异自动比对', '赵六', 'IN_PROGRESS', DAY5AGO, DAY14, DAY5AGO, TODAY]);
  await db.prepare(`INSERT INTO projects (id, portfolio_id, name, system, description, manager, status, planned_start_date, planned_end_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run([pr3Id, p2Id, '成本核算优化', '财务管理系统', '优化产品成本核算流程，实现标准成本与实际成本差异分析', '钱七', 'PLANNING', DAY3, DAY14, DAY3, DAY3]);

  // ============================================================
  // TASKS (12 total, covering all statuses)
  // ============================================================
  interface TaskSeed {
    projectId: string; system: string; module: string; demandType: string;
    demandCode: string; priority: string; proposer: string; description: string;
    plannedStartDate: string; businessContact: string; businessConsultant: string;
    developer: string; status: string; actualHours: number; estimatedHours: number;
    notes: string; tags: string;
  }

  const taskSeeds: TaskSeed[] = [
    { projectId: pr1Id, system: '资产管理平台', module: '折旧模块', demandType: 'NEW_FEATURE', demandCode: 'REQ-资产管理平台-折旧-001', priority: 'P0', proposer: '业务部-陈总', description: '新增双倍余额递减法折旧计算方式，支持按资产类别配置折旧率，自动计算年折旧额', plannedStartDate: DAY10AGO, businessContact: '陈经理', businessConsultant: '孙顾问', developer: '王五', status: 'DEVELOPING', actualHours: 24, estimatedHours: 40, notes: '已完成需求评估(结论:通过)和方案编写，方案评审已通过', tags: '折旧,核心' },
    { projectId: pr1Id, system: '资产管理平台', module: '折旧模块', demandType: 'NEW_FEATURE', demandCode: 'REQ-资产管理平台-折旧-002', priority: 'P1', proposer: '财务部-李总', description: '新增年数总和法折旧计算，支持自定义使用年限和残值率', plannedStartDate: DAY5AGO, businessContact: '陈经理', businessConsultant: '孙顾问', developer: '王五', status: 'SOLUTION_WRITING', actualHours: 8, estimatedHours: 24, notes: '需求评估结论：建议引入', tags: '折旧,IFRS16' },
    { projectId: pr1Id, system: '资产管理平台', module: '折旧模块', demandType: 'OPTIMIZATION', demandCode: 'REQ-资产管理平台-折旧-003', priority: 'P1', proposer: 'IT运维-周工', description: '大批量资产(10000+)折旧计算超时，需优化批量计算算法', plannedStartDate: DAY3, businessContact: '周工', businessConsultant: '孙顾问', developer: '王五', status: 'REQ_EVALUATING', actualHours: 0, estimatedHours: 16, notes: '当前批量计算10000条资产折旧耗时约5分钟', tags: '性能,优化' },
    { projectId: pr1Id, system: '资产管理平台', module: '折旧模块', demandType: 'NEW_FEATURE', demandCode: 'REQ-资产管理平台-折旧-004', priority: 'P0', proposer: '合规部-周总', description: '新增使用权资产和租赁负债核算，支持租赁付款额现值计算', plannedStartDate: DAY10AGO, businessContact: '陈经理', businessConsultant: '孙顾问', developer: '王五', status: 'DEPLOYED', actualHours: 48, estimatedHours: 40, notes: '已上线。实际耗时超出预估', tags: '租赁,IFRS16,合规' },
    { projectId: pr1Id, system: '资产管理平台', module: '折旧模块', demandType: 'OPTIMIZATION', demandCode: 'REQ-资产管理平台-折旧-005', priority: 'P3', proposer: 'IT运维-周工', description: '增加详细计算日志，方便问题排查', plannedStartDate: YESTERDAY, businessContact: '周工', businessConsultant: '孙顾问', developer: '王五', status: 'CLOSED', actualHours: 1, estimatedHours: 2, notes: '已完成并关闭', tags: '日志,优化' },
    { projectId: pr2Id, system: '资产管理平台', module: '盘点模块', demandType: 'NEW_FEATURE', demandCode: 'REQ-资产管理平台-盘点-001', priority: 'P0', proposer: '审计部-吴总', description: '支持RFID手持终端扫码盘点，自动匹配资产信息，离线盘点模式', plannedStartDate: DAY5AGO, businessContact: '刘经理', businessConsultant: '郑顾问', developer: '赵六', status: 'TESTING', actualHours: 40, estimatedHours: 60, notes: '已开发完成，测试中', tags: 'RFID,移动端' },
    { projectId: pr2Id, system: '资产管理平台', module: '盘点模块', demandType: 'NEW_FEATURE', demandCode: 'REQ-资产管理平台-盘点-002', priority: 'P1', proposer: '审计部-吴总', description: '盘点数据与账面数据自动比对，生成差异报告(盘盈/盘亏)', plannedStartDate: DAY3, businessContact: '刘经理', businessConsultant: '郑顾问', developer: '赵六', status: 'DEVELOPING', actualHours: 16, estimatedHours: 32, notes: '', tags: '比对,报告' },
    { projectId: pr2Id, system: '资产管理平台', module: '盘点模块', demandType: 'OPTIMIZATION', demandCode: 'REQ-资产管理平台-盘点-003', priority: 'P2', proposer: '财务部-李总', description: '优化盘点报告输出格式，支持PDF和Excel双格式导出', plannedStartDate: TOMORROW, businessContact: '刘经理', businessConsultant: '郑顾问', developer: '赵六', status: 'SOLUTION_REVIEWING', actualHours: 4, estimatedHours: 8, notes: '方案已编写，评审中', tags: '报告,模板,导出' },
    { projectId: pr2Id, system: '资产管理平台', module: '盘点模块', demandType: 'BUG_FIX', demandCode: 'REQ-资产管理平台-盘点-004', priority: 'P0', proposer: 'IT运维-周工', description: '大文件(>20MB)上传偶发超时，需修复上传组件', plannedStartDate: YESTERDAY, businessContact: '周工', businessConsultant: '郑顾问', developer: '赵六', status: 'READY_TO_DEPLOY', actualHours: 2, estimatedHours: 2, notes: '已修复上传超时问题，待上线', tags: '附件,bug' },
    { projectId: pr3Id, system: '财务管理系统', module: '成本核算', demandType: 'NEW_FEATURE', demandCode: 'REQ-财务系统-成本-001', priority: 'P1', proposer: '财务部-张总', description: '新增成本差异分析报表，自动计算材料/人工/制造费用差异', plannedStartDate: DAY3, businessContact: '林经理', businessConsultant: '黄顾问', developer: '钱七', status: 'SOLUTION_WRITING', actualHours: 0, estimatedHours: 32, notes: '需求评估结论：需对接ERP成本模块', tags: '成本,报表' },
    { projectId: pr3Id, system: '财务管理系统', module: '成本核算', demandType: 'NEW_FEATURE', demandCode: 'REQ-财务系统-成本-002', priority: 'P2', proposer: '财务部-张总', description: '支持按工时、产量、面积等多种分摊标准，自动分配间接成本', plannedStartDate: DAY7, businessContact: '林经理', businessConsultant: '黄顾问', developer: '钱七', status: 'REQ_EVALUATING', actualHours: 0, estimatedHours: 24, notes: '原始需求较复杂，需要进一步评估', tags: '成本,分摊' },
    { projectId: pr3Id, system: '财务管理系统', module: '预算管理', demandType: 'NEW_FEATURE', demandCode: 'REQ-财务系统-预算-001', priority: 'P1', proposer: '财务部-赵总', description: '实时展示各部门预算执行情况，超预算自动预警', plannedStartDate: DAY5AGO, businessContact: '马经理', businessConsultant: '黄顾问', developer: '钱七', status: 'DEVELOPING', actualHours: 20, estimatedHours: 40, notes: '已完成需求和方案，开发中', tags: '预算,看板,预警' },
  ];

  const taskIds: string[] = [];
  for (const t of taskSeeds) {
    const taskId = uid();
    taskIds.push(taskId);
    const tagsArray = JSON.stringify(t.tags.split(',').map((s: string) => s.trim()));

    await db.prepare(`INSERT INTO tasks (id, project_id, system, module, demand_type, demand_code, priority, proposer, description, planned_start_date, business_contact, business_consultant, developer, status, actual_hours, estimated_hours, notes, tags, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run([
      taskId, t.projectId, t.system, t.module, t.demandType, t.demandCode,
      t.priority, t.proposer, t.description, t.plannedStartDate,
      t.businessContact, t.businessConsultant, t.developer, t.status,
      t.actualHours, t.estimatedHours, t.notes, tagsArray, NOW, NOW,
    ]);

    await createPhases(db, taskId, t.status, t.plannedStartDate);
    await createHistory(db, taskId, t.status);
  }

  // ============================================================
  // PERSONAL TASKS (6 active + 2 completed = 8 total)
  // ============================================================
  const personalTasks: any[][] = [
    ['本周五之前完成折旧模块代码审查', '审查双倍余额递减法和年数总和法的代码实现', '工作', 'P1', TODAY, '代码审查,折旧'],
    ['准备资产盘点培训材料', '为业务部门准备RFID盘点操作培训PPT', '工作', 'P2', TOMORROW, '培训,盘点'],
    ['购买办公用品', 'A4纸、笔记本、记号笔等', '生活', 'P3', TOMORROW, '办公'],
    ['完成IFRS16学习笔记整理', '整理IFRS16租赁准则学习笔记，更新团队wiki', '学习', 'P2', DAY3, '学习,IFRS16'],
    ['预约下周项目例会', '与各系统负责人确认下周例会时间', '工作', 'P1', TODAY, '会议'],
    ['审核成本核算优化方案', '审阅成本核算优化的需求评估文档', '工作', 'P0', YESTERDAY, '审核,成本'],
  ];

  for (const pt of personalTasks) {
    const ptId = uid();
    // NOTE: personal_tasks table does NOT have updated_at column
    await db.prepare(`INSERT INTO personal_tasks (id, title, description, list_name, priority, due_date, tags, is_completed, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run([
      ptId, pt[0], pt[1], pt[2], pt[3], pt[4],
      JSON.stringify((pt[5] as string).split(',').map((s: string) => s.trim())),
      0, 'admin', NOW,
    ]);
  }

  // Completed personal tasks
  await db.prepare(`INSERT INTO personal_tasks (id, title, description, list_name, priority, due_date, tags, is_completed, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run([
    uid(), '完成折旧模块需求文档', '已完成双倍余额递减法需求文档编写', '工作', 'P0', DAY5AGO, JSON.stringify(['折旧', '文档']), 1, 'admin', DAY5AGO,
  ]);
  await db.prepare(`INSERT INTO personal_tasks (id, title, description, list_name, priority, due_date, tags, is_completed, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run([
    uid(), '升级Node.js到最新版本', '开发环境Node.js升级到v24', '学习', 'P3', DAY10AGO, JSON.stringify(['环境']), 1, 'admin', DAY10AGO,
  ]);

  // ============================================================
  // NOTIFICATIONS (after all tasks exist)
  // ============================================================
  try {
    const adminUser = await db.prepare("SELECT id FROM users WHERE username = 'admin'").get() as any;
    if (adminUser?.id) {
      await seedNotifications(adminUser.id, taskIds);
    }
  } catch (e) {
    console.warn('[Seed] Failed to seed notifications:', e);
  }

  // SAVE to disk — critical! sql.js only persists when save() is called.
  // The seed service uses prepare().run() which does NOT auto-trigger save.
  // Without this, seed data exists only in memory and is LOST on restart.
  try {
    db.save();
    console.log('[Seed] ✅ Data saved to disk');
  } catch (e: any) {
    console.error('[Seed] ❌ Failed to save data:', e.message);
  }

  console.log('[Seed] Demo data populated: 2 portfolios, 3 projects, 12 tasks, 8 personal tasks');
}

// ---- Helpers ----

async function createPhases(db: ReturnType<typeof getSqlite>, taskId: string, status: string, plannedStart: string): Promise<void> {
  const phases = [
    { p: 'reqEval', offset: 0 },
    { p: 'solutionWrite', offset: 3 },
    { p: 'solutionReview', offset: 6 },
    { p: 'development', offset: 9 },
    { p: 'testing', offset: 16 },
    { p: 'deployment', offset: 22 },
  ];

  const phaseOrder = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
  const currentPhaseIdx = phaseOrder.indexOf(
    { NOT_STARTED: 'reqEval', REQ_EVALUATING: 'reqEval', SOLUTION_WRITING: 'solutionWrite',
      SOLUTION_REVIEWING: 'solutionReview', DEVELOPING: 'development', TESTING: 'testing',
      READY_TO_DEPLOY: 'deployment', DEPLOYED: 'deployment', CLOSED: 'deployment', CANCELLED: 'reqEval' }[status] || 'reqEval'
  );

  const conclusionMap: Record<string, string> = {
    reqEval: '通过，建议实施', solutionWrite: '方案已完成，待评审',
    solutionReview: '评审通过', development: '开发中', testing: '测试通过', deployment: '上线完成',
  };

  for (const ph of phases) {
    const plannedDate = addDays(plannedStart, ph.offset);
    const isCompleted = phaseOrder.indexOf(ph.p) <= currentPhaseIdx;
    // NOTE: task_phases table does NOT have created_at/updated_at columns
    await db!.prepare(`INSERT INTO task_phases (id, task_id, phase, planned_date, actual_date, conclusion)
      VALUES (?, ?, ?, ?, ?, ?)`).run([
      uid(), taskId, ph.p, plannedDate,
      isCompleted ? addDays(plannedDate, 1) : null,
      isCompleted ? (conclusionMap[ph.p] || '') : null,
    ]);
  }
}

async function createHistory(d: ReturnType<typeof getSqlite>, taskId: string, status: string): Promise<void> {
  const db = d!;
  // NOTE: operation_history table does NOT have created_at/updated_at columns
  await db.prepare(`INSERT INTO operation_history (id, task_id, operation_type, operator, notes, operated_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run([uid(), taskId, 'CREATE', 'admin', '创建任务', NOW]);

  if (status !== 'NOT_STARTED') {
    await db.prepare(`INSERT INTO operation_history (id, task_id, operation_type, operator, notes, operated_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run([uid(), taskId, 'STATUS_CHANGE', 'admin', '状态变更: 未开始 → 需求评估', addDays(YESTERDAY, -10)]);
  }
  if (['SOLUTION_WRITING', 'SOLUTION_REVIEWING', 'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED', 'CLOSED'].includes(status)) {
    await db.prepare(`INSERT INTO operation_history (id, task_id, operation_type, operator, notes, operated_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run([uid(), taskId, 'STATUS_CHANGE', 'admin', '状态变更: 需求评估 → 方案编写', addDays(YESTERDAY, -7)]);
  }
  if (['DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED', 'CLOSED'].includes(status)) {
    await db.prepare(`INSERT INTO operation_history (id, task_id, operation_type, operator, notes, operated_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run([uid(), taskId, 'STATUS_CHANGE', 'admin', '状态变更: 方案编写 → 开发', addDays(YESTERDAY, -4)]);
  }
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
