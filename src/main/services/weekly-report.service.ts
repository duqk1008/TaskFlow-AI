/**
 * TaskFlow — Weekly Report Service
 *
 * Generates project weekly reports using AI and exports to Excel.
 * Supports multiple projects in a single report.
 */

import { getDb } from '../database';
import * as XLSX from 'xlsx';
import * as aiService from './ai.service';
import { app } from 'electron';
import path from 'path';
import type { WeeklyReportData, WeeklyReportItem, WeeklyPendingItem, WeeklySupportItem, WeeklyNotificationItem } from '../../shared/ipc/types';
import { getLatestProgressForWeek } from './task-progress.service';

// ============================================================
// Generate weekly report (multi-project)
// ============================================================

export async function generateWeeklyReport(
  projectIds: string[],
  startDate: string,
  endDate: string,
  aiConfigId?: string
): Promise<WeeklyReportData> {
  if (!projectIds || projectIds.length === 0) {
    throw new Error('请至少选择一个项目');
  }

  const db = getDb();
  const placeholders = projectIds.map(() => '?').join(',');

  // 1. Get all projects info
  const projRows: any[] = await db.prepare(
    `SELECT * FROM projects WHERE id IN (${placeholders})`
  ).all(...projectIds);
  const projects = projRows.map((r: any) => ({
    id: r.id,
    name: r.name,
    system: r.system,
    manager: r.manager,
    status: r.status,
  }));

  if (projects.length === 0) throw new Error('未找到所选项目');

  const projectNames = projects.map((p) => p.name).join('、');

  // 2. Get tasks from all selected projects (include tasks with NULL dates or any status except NOT_STARTED)
  const taskRows: any[] = await db.prepare(
    `SELECT * FROM tasks WHERE project_id IN (${placeholders}) AND status != 'NOT_STARTED' ORDER BY project_id, demand_code`
  ).all(...projectIds);

  const tasks = taskRows.map((r: any) => ({
    projectName: projects.find((p: any) => p.id === r.project_id)?.name || '',
    demandCode: r.demand_code,
    description: r.description,
    status: r.status,
    developer: r.developer,
    priority: r.priority,
    plannedStartDate: r.planned_start_date,
    actualHours: r.actual_hours,
    estimatedHours: r.estimated_hours,
    module: r.module,
    demandType: r.demand_type,
    notes: r.notes,
  }));

  // 3. Get phases grouped by task
  const taskIds: string[] = taskRows.map((r: any) => r.id);
  let phases: any[] = [];
  if (taskIds.length > 0) {
    const tPlaceholders = taskIds.map(() => '?').join(',');
    const phaseRows: any[] = await db.prepare(
      `SELECT tp.*, t.demand_code, t.project_id FROM task_phases tp JOIN tasks t ON tp.task_id = t.id WHERE tp.task_id IN (${tPlaceholders}) ORDER BY tp.task_id, tp.phase`
    ).all(...taskIds);
    phases = phaseRows.map((r: any) => ({
      projectName: projects.find((p: any) => p.id === r.project_id)?.name || '',
      demandCode: r.demand_code,
      phase: r.phase,
      plannedDate: r.planned_date,
      actualDate: r.actual_date,
      conclusion: r.conclusion,
    }));
  }

  // 4. Get operation history
  let history: any[] = [];
  if (taskIds.length > 0) {
    const tPlaceholders = taskIds.map(() => '?').join(',');
    const histRows: any[] = await db.prepare(
      `SELECT * FROM operation_history WHERE task_id IN (${tPlaceholders}) AND operated_at >= ? AND operated_at <= ? ORDER BY operated_at DESC`
    ).all(...taskIds, startDate, endDate);
    history = histRows.map((r: any) => ({
      taskId: r.task_id,
      demandCode: (taskRows as any[]).find((t: any) => t.id === r.task_id)?.demand_code || '',
      operationType: r.operation_type,
      changes: r.changes,
      operator: r.operator,
      operatedAt: r.operated_at,
      notes: r.notes,
    }));
  }

  // 5. Build AI prompt with task data
  const statusLabels: Record<string, string> = {
    NOT_STARTED: '待启动', DEVELOPING: '开发中', TESTING: '测试中',
    ACCEPTED: '已验收', DEPLOYED: '已上线', DEFERRED: '已延期',
    COMPLETED: '已完成', IN_PROGRESS: '进行中',
  };

  // Group tasks by project for better presentation
  const tasksByProject: Record<string, any[]> = {};
  for (const t of tasks) {
    const pn = t.projectName || '未知项目';
    if (!tasksByProject[pn]) tasksByProject[pn] = [];
    tasksByProject[pn].push(t);
  }

  let taskSummary = '';
  for (const [pn, ptasks] of Object.entries(tasksByProject)) {
    taskSummary += `\n【项目：${pn}】\n`;
    // Fetch weekly progress for each task
    for (const t of ptasks) {
      const taskId = taskRows.find((r: any) => r.demand_code === t.demandCode)?.id;
      const progressInfo = taskId ? await getLatestProgressForWeek(taskId, startDate, endDate) : null;
      const progressStr = progressInfo ? ` | 本周进度: ${progressInfo.progress} | 下周计划: ${progressInfo.plan}` : '';
      taskSummary += `- ${t.demandCode} [${t.module}/${t.demandType}] ${t.description.substring(0, 80)} | 状态: ${statusLabels[t.status] || t.status} | 负责人: ${t.developer} | 优先级: ${t.priority} | 计划: ${t.plannedStartDate} | 工时: ${t.actualHours || 0}h/${t.estimatedHours || '-'}h${progressStr}\n`;
    }
  }

  const phaseSummary = phases.map(p =>
    `- [${p.projectName}] ${p.demandCode} 阶段:${p.phase} 计划:${p.plannedDate || '-'} 实际:${p.actualDate || '-'}`
  ).join('\n');

  const historySummary = history.map(h =>
    `- ${h.demandCode} ${h.operationType} 操作人:${h.operator} 时间:${h.operatedAt}`
  ).join('\n');

  const projectListStr = projects.map((p) => `${p.name}(${p.system || '-'})`).join('、');

  const prompt = `你是一个专业的项目管理助理。请根据以下多项目任务数据，生成一份综合项目周报。

涉及项目（${projects.length} 个）：${projectListStr}
报告周期：${startDate} 至 ${endDate}

== 任务列表（${tasks.length} 条，按项目分组）==
${taskSummary || '暂无任务数据'}

== 阶段进展 ==
${phaseSummary || '暂无阶段数据'}

== 操作记录 ==
${historySummary || '暂无操作记录'}

请严格按照以下 JSON 格式输出（只输出 JSON，不要添加其他内容）：
{
  "progressItems": [
    {"seq": 1, "taskItem": "任务项名称（含项目名）", "weeklyProgress": "本周完成情况", "existingProblems": "存在的问题", "nextWeekPlan": "下周计划", "responsiblePerson": "负责人"}
  ],
  "pendingItems": [
    {"seq": 1, "pendingItem": "待处理事项（含项目名）", "currentStatus": "进行中/已完成/未开始", "urgencyLevel": "高/中/低", "expectedCompletionDate": "预计完成日期", "remarks": "备注"}
  ],
  "supportItems": [
    {"seq": 1, "supportItem": "需要支持的事项", "supportContent": "具体需要支持的内容", "contactPerson": "对接人/部门", "expectedCompletionDate": "期望完成时间", "remarks": "备注"}
  ],
  "notificationItems": [
    {"seq": 1, "notificationItem": "通报事项", "notificationContent": "通报具体内容", "scope": "涉及范围", "status": "处理状态", "remarks": "备注"}
  ]
}

要求：
1. progressItems 按项目分组，每项任务对应一条，项目名用【】标注
2. 根据阶段完成情况判断进度和问题
3. pendingItems 列出未完成或阻塞的任务（含项目名）
4. supportItems 列出需要外部支持的项
5. notificationItems 通报重要状态变更
6. 所有内容必须真实反映数据，不要编造`;

  // 6. Call AI
  let aiResult: string;
  try {
    aiResult = await aiService.aiChat(
      [{ role: 'system', content: '你是一个专业的项目管理助理，擅长生成项目周报。请严格按 JSON 格式输出。' }, { role: 'user', content: prompt }],
      aiConfigId
    );
  } catch (e: any) {
    console.warn('[WeeklyReport] AI report generation failed, using fallback:', e);
    return generateFallbackReport(projects, tasks, startDate, endDate);
  }

  // 7. Parse AI response
  try {
    let jsonStr = aiResult;
    const jsonMatch = aiResult.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) jsonStr = jsonMatch[1];

    const parsed = JSON.parse(jsonStr.trim());

    return {
      projectName: projectNames,
      reportDate: new Date().toLocaleDateString('zh-CN'),
      reportPeriod: `${startDate} 至 ${endDate}`,
      reporter: projects[0]?.manager || 'system',
      progressItems: (parsed.progressItems || []).map((item: any, idx: number) => ({
        seq: idx + 1,
        taskItem: item.taskItem || '',
        weeklyProgress: item.weeklyProgress || '',
        existingProblems: item.existingProblems || '',
        nextWeekPlan: item.nextWeekPlan || '',
        responsiblePerson: item.responsiblePerson || '',
      })),
      pendingItems: (parsed.pendingItems || []).map((item: any, idx: number) => ({
        seq: idx + 1,
        pendingItem: item.pendingItem || '',
        currentStatus: item.currentStatus || '',
        urgencyLevel: item.urgencyLevel || '中',
        expectedCompletionDate: item.expectedCompletionDate || '',
        remarks: item.remarks || '',
      })),
      supportItems: (parsed.supportItems || []).map((item: any, idx: number) => ({
        seq: idx + 1,
        supportItem: item.supportItem || '',
        supportContent: item.supportContent || '',
        contactPerson: item.contactPerson || '',
        expectedCompletionDate: item.expectedCompletionDate || '',
        remarks: item.remarks || '',
      })),
      notificationItems: (parsed.notificationItems || []).map((item: any, idx: number) => ({
        seq: idx + 1,
        notificationItem: item.notificationItem || '',
        notificationContent: item.notificationContent || '',
        scope: item.scope || '',
        status: item.status || '',
        remarks: item.remarks || '',
      })),
    };
  } catch (e) {
    console.warn('[WeeklyReport] Failed to parse AI response, using fallback:', e);
    return generateFallbackReport(projects, tasks, startDate, endDate);
  }
}

// ============================================================
// Fallback report (when AI is unavailable)
// ============================================================

function generateFallbackReport(projects: any[], tasks: any[], startDate: string, endDate: string): WeeklyReportData {
  const inProgressTasks = tasks.filter((t: any) => t.status === 'DEVELOPING' || t.status === 'TESTING' || t.status === 'IN_PROGRESS');
  const completedTasks = tasks.filter((t: any) => t.status === 'COMPLETED' || t.status === 'DEPLOYED');
  const deferredTasks = tasks.filter((t: any) => t.status === 'DEFERRED');

  const progressItems: WeeklyReportItem[] = tasks.map((t, idx) => ({
    seq: idx + 1,
    taskItem: t.projectName ? `【${t.projectName}】${t.demandCode} ${t.description.substring(0, 50)}` : `${t.demandCode} ${t.description.substring(0, 50)}`,
    weeklyProgress: t.status === 'COMPLETED' || t.status === 'DEPLOYED' ? '已完成' :
                    t.status === 'DEVELOPING' ? '开发中' :
                    t.status === 'TESTING' ? '测试中' : '进行中',
    existingProblems: '',
    nextWeekPlan: t.status === 'COMPLETED' || t.status === 'DEPLOYED' ? '' : '持续推进',
    responsiblePerson: t.developer || '',
  }));

  const pendingItems: WeeklyPendingItem[] = deferredTasks.map((t, idx) => ({
    seq: idx + 1,
    pendingItem: t.projectName ? `【${t.projectName}】${t.demandCode} 延期任务` : `${t.demandCode} 延期任务`,
    currentStatus: '未完成',
    urgencyLevel: t.priority === 'P0' ? '高' : t.priority === 'P1' ? '高' : '中',
    expectedCompletionDate: '',
    remarks: t.notes || '',
  }));

  const projectNames = projects.map((p) => p.name).join('、');

  return {
    projectName: projectNames,
    reportDate: new Date().toLocaleDateString('zh-CN'),
    reportPeriod: `${startDate} 至 ${endDate}`,
    reporter: projects[0]?.manager || 'system',
    progressItems,
    pendingItems,
    supportItems: [],
    notificationItems: [],
  };
}

// ============================================================
// Export to Excel
// ============================================================

export async function exportWeeklyReport(
  data: WeeklyReportData,
  filePath?: string
): Promise<string> {
  let outputPath = filePath;
  if (!outputPath) {
    const docsPath = app.getPath('documents');
    const fileName = `周报-${data.reportDate.replace(/\//g, '')}.xlsx`;
    outputPath = path.join(docsPath, fileName);
  }

  const wb = XLSX.utils.book_new();
  const rows: any[][] = [];

  // ── Row 0: Title (merged) ──
  rows.push(['周报反馈模板', '', '', '', '', '']);

  // ── Row 1: Report period + reporter ──
  const startStr = data.reportPeriod.split('至')[0]?.trim() || '';
  const endStr = data.reportPeriod.split('至')[1]?.trim() || '';
  rows.push([
    '报告周期：',
    `第${getWeekNumber(startStr)}周（${formatMonthDay(startStr)} ~ ${formatMonthDay(endStr)}）`,
    '开始、结束时间',
    '报告人：',
    data.reporter || '',
    '',
  ]);

  // ── Row 2: empty ──
  rows.push([]);

  // ── Section 1: 项目进度（多个项目换行显示） ──
  rows.push(['一、项目进度（多个项目换行显示）', '', '', '', '', '']);
  rows.push(['序号', '任务项', '本周进展', '存在问题', '下周计划', '负责人']);

  const progressData = data.progressItems.length > 0
    ? data.progressItems
    : [{ seq: 1, taskItem: '', weeklyProgress: '', existingProblems: '', nextWeekPlan: '', responsiblePerson: '' }];

  for (const item of progressData) {
    rows.push([
      item.seq,
      item.taskItem,
      item.weeklyProgress,
      item.existingProblems,
      item.nextWeekPlan,
      item.responsiblePerson,
    ]);
  }

  // ── Row: empty ──
  rows.push([]);

  // ── Section 2: 待处理事项 ──
  rows.push(['二、待处理事项', '', '', '', '', '']);
  rows.push(['序号', '待处理事项', '当前状态', '紧急程度', '预计完成时间', '备注']);

  const pendingData = data.pendingItems.length > 0
    ? data.pendingItems
    : [{ seq: 1, pendingItem: '', currentStatus: '', urgencyLevel: '□紧急 □一般 □低', expectedCompletionDate: '', remarks: '' }];

  for (const item of pendingData) {
    const urgency = item.urgencyLevel === '高' ? '□紧急 □一般 □低'
      : item.urgencyLevel === '低' ? '□紧急 □一般 □低'
      : '□紧急 □一般 □低';
    rows.push([
      item.seq,
      item.pendingItem,
      item.currentStatus,
      urgency,
      item.expectedCompletionDate,
      item.remarks,
    ]);
  }

  // ── Row: empty ──
  rows.push([]);

  // ── Section 3: 需要支持的事项 ──
  rows.push(['三、需要支持的事项', '', '', '', '', '']);
  rows.push(['序号', '支持事项', '需要支持内容', '对接人/部门', '期望完成时间', '备注']);

  const supportData = data.supportItems.length > 0
    ? data.supportItems
    : [{ seq: 1, supportItem: '', supportContent: '', contactPerson: '', expectedCompletionDate: '', remarks: '' }];

  for (const item of supportData) {
    rows.push([
      item.seq,
      item.supportItem,
      item.supportContent,
      item.contactPerson,
      item.expectedCompletionDate,
      item.remarks,
    ]);
  }

  // ── Row: empty ──
  rows.push([]);

  // ── Section 4: 通报情况 ──
  rows.push(['四、通报情况', '', '', '', '', '']);
  rows.push(['序号', '通报事项', '通报内容', '涉及范围', '处理状态', '备注']);

  const notificationData = data.notificationItems.length > 0
    ? data.notificationItems
    : [{ seq: 1, notificationItem: '', notificationContent: '', scope: '', status: '', remarks: '' }];

  for (const item of notificationData) {
    rows.push([
      item.seq,
      item.notificationItem,
      item.notificationContent,
      item.scope,
      item.status,
      item.remarks,
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Column widths matching template
  ws['!cols'] = [
    { wch: 8 },  // 序号
    { wch: 30 }, // 任务项/待处理事项/支持事项/通报事项
    { wch: 24 }, // 本周进展/当前状态/需要支持内容/通报内容
    { wch: 24 }, // 存在问题/紧急程度/对接人/涉及范围
    { wch: 18 }, // 下周计划/预计完成时间/期望完成时间/处理状态
    { wch: 14 }, // 负责人/备注
  ];

  // Merge title row
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
  ];

  XLSX.utils.book_append_sheet(wb, ws, '周报');
  XLSX.writeFile(wb, outputPath);

  console.log('[WeeklyReport] Exported to:', outputPath);
  return outputPath;
}

// ── Helper: format date string to "M月D日" ──
function formatMonthDay(dateStr: string): string {
  if (!dateStr) return '__月__日';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  } catch {
    return dateStr;
  }
}

// ── Helper: calculate ISO week number ──
function getWeekNumber(dateStr: string): string {
  if (!dateStr) return '___';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '___';
    const jan1 = new Date(d.getFullYear(), 0, 1);
    const days = Math.floor((d.getTime() - jan1.getTime()) / 86400000);
    return String(Math.ceil((days + jan1.getDay() + 1) / 7)).padStart(2, '0');
  } catch {
    return '___';
  }
}
