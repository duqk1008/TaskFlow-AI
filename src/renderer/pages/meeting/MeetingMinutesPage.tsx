/**
 * TaskFlow-AI — Meeting Minutes Page
 *
 * Full-featured meeting minutes management: list, create/edit, detail view,
 * AI summarization, recording simulation, and HTML export.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  notification, Modal, Form, Input, DatePicker, Select, Button, Card, Table,
  Space, Tag, Popconfirm, Drawer, Typography, Divider, Row, Col, Tooltip,
  Badge, message, Empty, Spin, Descriptions, Collapse,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, DownloadOutlined,
  AudioOutlined, AudioMutedOutlined, RobotOutlined, FileTextOutlined,
  CalendarOutlined, ClockCircleOutlined, TeamOutlined, EnvironmentOutlined,
  UserOutlined, ReloadOutlined, SearchOutlined, CheckSquareOutlined,
  SoundOutlined, SettingOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { ipc } from '../../ipc';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

// ─── Inline Type Definitions ────────────────────────────────────────────────

interface ResolutionItem {
  seq?: number;
  content: string;
  responsible: string;
}

interface ActionItem {
  seq?: number;
  content: string;
  deadline: string; // YYYY-MM-DD
  responsible: string;
}

interface MeetingMinute {
  id: string;
  title: string;
  meetingDate: string;
  meetingTime: string;
  location: string;
  host: string;
  projectId: string;
  projectName: string;
  attendees: string[];
  absentees: string[];
  distribution: string;
  recorder: string;
  reviewer: string;
  approver: string;
  agenda: string;
  content: string;
  resolutions: ResolutionItem[];
  actionItems: ActionItem[];
  recordingPath: string;
  recordingDuration: number;
  aiSummary: string;
  aiResolutions: ResolutionItem[];
  aiActionItems: ActionItem[];
  createdAt: string;
  updatedAt: string;
}

interface MeetingSummary {
  summary: string;
  resolutions: ResolutionItem[];
  actionItems: ActionItem[];
}

interface ProjectItem {
  id: string;
  name: string;
  system: string;
}

// ─── Recording Timer Hook ───────────────────────────────────────────────────

function useRecordingTimer(isRecording: boolean) {
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isRecording) {
      setElapsed(0);
      intervalRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRecording]);

  const formatTime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  };

  return { elapsed, formatted: formatTime(elapsed) };
}

// ─── Main Component ─────────────────────────────────────────────────────────

export function MeetingMinutesPage() {
  const navigate = useNavigate();
  const [form] = Form.useForm();

  // ── List state ──
  const [meetings, setMeetings] = useState<MeetingMinute[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchTitle, setSearchTitle] = useState('');
  const [dateRangeFilter, setDateRangeFilter] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);
  const [projectFilter, setProjectFilter] = useState<string | undefined>(undefined);

  // ── Projects ──
  const [projects, setProjects] = useState<ProjectItem[]>([]);

  // ── Drawer state ──
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit' | 'detail'>('create');
  const [editingMeeting, setEditingMeeting] = useState<MeetingMinute | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // ── Recording state ──
  const [isRecording, setIsRecording] = useState(false);
  const [recordingFilePath, setRecordingFilePath] = useState('');
  const recordingFilePathRef = useRef('');
  const [recordingDuration, setRecordingDuration] = useState(0);
  const { elapsed: recordingElapsed, formatted: recordingFormatted } = useRecordingTimer(isRecording);

  // ── Real-time transcription state ──
  const [transcript, setTranscript] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speechApiSupported, setSpeechApiSupported] = useState(true);
  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef('');

  // ── AI state ──
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<MeetingSummary | null>(null);

  // ── FunASR state ──
  const [funasrLoading, setFunasrLoading] = useState(false);
  const [funasrServerUrl, setFunasrServerUrl] = useState(() => {
    return localStorage.getItem('funasr_server_url') || 'http://localhost:8080';
  });
  const [funasrShowSettings, setFunasrShowSettings] = useState(false);
  const [funasrTranscript, setFunasrTranscript] = useState('');

  // ── Initialize speech recognition on mount ──
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechApiSupported(false);
    }
  }, []);

  // ─── Load Projects ──────────────────────────────────────────────────────

  useEffect(() => {
    (async () => {
      try {
        const result = await ipc.invoke('project:list');
        if (result.success && result.data) setProjects(result.data as unknown as ProjectItem[]);
      } catch { /* silent */ }
    })();
  }, []);

  // ─── Fetch Meetings ─────────────────────────────────────────────────────

  const fetchMeetings = useCallback(async () => {
    setLoading(true);
    try {
      const filters: Record<string, any> = { page, pageSize };
      if (searchTitle) filters.keyword = searchTitle;
      if (projectFilter) filters.projectId = projectFilter;
      if (dateRangeFilter && dateRangeFilter[0]) filters.dateFrom = dateRangeFilter[0].format('YYYY-MM-DD');
      if (dateRangeFilter && dateRangeFilter[1]) filters.dateTo = dateRangeFilter[1].format('YYYY-MM-DD');

      const result = await ipc.invoke('meeting:list', filters);
      if (result.success && result.data) {
        setMeetings(result.data.items as unknown as MeetingMinute[]);
        setTotal(result.data.total);
      }
    } catch {
      message.error('加载会议纪要列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchTitle, projectFilter, dateRangeFilter]);

  useEffect(() => { fetchMeetings(); }, [fetchMeetings]);

  // ─── Create / Edit ──────────────────────────────────────────────────────

  const openCreateDrawer = () => {
    setDrawerMode('create');
    setEditingMeeting(null);
    setAiResult(null);
    setIsRecording(false);
    setTranscript('');
    transcriptRef.current = '';
    setFunasrTranscript('');
    setRecordingFilePath('');
    recordingFilePathRef.current = '';
    stopSpeechRecognition();
    form.resetFields();
    form.setFieldsValue({
      attendees: [],
      absentees: [],
      resolutions: [],
      actionItems: [],
    });
    setDrawerOpen(true);
  };

  const openEditDrawer = (meeting: MeetingMinute) => {
    setDrawerMode('edit');
    setEditingMeeting(meeting);
    setAiResult(null);
    setIsRecording(false);
    form.setFieldsValue({
      ...meeting,
      meetingDate: meeting.meetingDate ? dayjs(meeting.meetingDate) : undefined,
      attendees: meeting.attendees || [],
      absentees: meeting.absentees || [],
      resolutions: (meeting.resolutions || []).map((r: ResolutionItem) => ({
        ...r,
        deadline: r.deadline ? dayjs(r.deadline) : undefined,
      })),
      actionItems: (meeting.actionItems || []).map((a: ActionItem) => ({
        ...a,
        deadline: a.deadline ? dayjs(a.deadline) : undefined,
      })),
    });
    setDrawerOpen(true);
  };

  const openDetailDrawer = (meeting: MeetingMinute) => {
    setDrawerMode('detail');
    setEditingMeeting(meeting);
    setAiResult(null);
    setIsRecording(false);
    setDrawerOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const payload: Record<string, any> = {
        ...values,
        meetingDate: values.meetingDate?.format?.('YYYY-MM-DD') || values.meetingDate,
        resolutions: (values.resolutions || []).map((r: any, idx: number) => ({
          seq: idx + 1,
          content: r.content,
          responsible: r.responsible,
        })),
        actionItems: (values.actionItems || []).map((a: any, idx: number) => ({
          seq: idx + 1,
          content: a.content,
          deadline: a.deadline?.format?.('YYYY-MM-DD') || a.deadline || '',
          responsible: a.responsible,
        })),
      };

      let result;
      if (drawerMode === 'create') {
        result = await ipc.invoke('meeting:create', payload);
      } else {
        result = await ipc.invoke('meeting:update', editingMeeting!.id, payload);
      }

      if (result.success) {
        message.success(drawerMode === 'create' ? '会议纪要创建成功' : '会议纪要已更新');
        setDrawerOpen(false);
        fetchMeetings();
      } else {
        message.error(result.error || '操作失败');
      }
    } catch {
      // validation error — do nothing
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Delete ─────────────────────────────────────────────────────────────

  const handleDelete = async (id: string) => {
    try {
      const result = await ipc.invoke('meeting:delete', id);
      if (result.success) {
        message.success('会议纪要已删除');
        fetchMeetings();
      } else {
        message.error(result.error || '删除失败');
      }
    } catch {
      message.error('删除失败');
    }
  };

  // ─── Export ──────────────────────────────────────────────────────────────

  const handleExport = async (meeting: MeetingMinute) => {
    try {
      const result = await ipc.invoke('meeting:exportWord', meeting.id);
      if (result.success && result.data) {
        message.success(`导出成功: ${result.data}`);
      } else {
        message.error(result.error || '导出失败');
      }
    } catch {
      message.error('导出失败');
    }
  };

  // ─── Recording (renderer-side MediaRecorder + Speech Recognition) ───────────
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const savePromiseRef = useRef<Promise<string> | null>(null);

  /** Start speech recognition for real-time transcription */
  const startSpeechRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('[Speech] Web Speech API not supported in this environment');
      setSpeechApiSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'zh-CN'; // Chinese
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      const fullText = finalTranscript + (interim ? '...' : '');
      transcriptRef.current = finalTranscript;
      setTranscript(fullText);
    };

    recognition.onerror = (event: any) => {
      console.warn('[Speech] Recognition error:', event.error);
      if (event.error === 'not-allowed') {
        message.warning('语音识别权限被拒绝');
      }
      // 'no-speech' and 'aborted' are expected — don't show error
    };

    recognition.onend = () => {
      // Restart if still recording (auto-restart loop)
      if (recognitionRef.current && recognitionRef.current._active) {
        try { recognition.start(); } catch { /* already started */ }
      } else {
        setIsTranscribing(false);
      }
    };

    recognition._active = true;
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsTranscribing(true);
    } catch (err) {
      console.warn('[Speech] Failed to start:', err);
    }
  };

  /** Stop speech recognition */
  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      recognitionRef.current._active = false;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsTranscribing(false);
  };

  const handleStartRecording = async () => {
    try {
      // 1. Get file path from main process
      const filePath = await ipc.invoke('recorder:start') as unknown as string;
      recordingFilePathRef.current = filePath;

      // 2. Request microphone in renderer process
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];

      // 3. Start MediaRecorder
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        // Save the audio blob to file
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        savePromiseRef.current = new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = async () => {
            try {
              const base64 = (reader.result as string).split(',')[1];
              const savedPath = await ipc.invoke('recorder:saveBlob', filePath, base64);
              setRecordingFilePath(savedPath as unknown as string);
              message.success('🎙️ 录音文件已保存');
              resolve(savedPath as string);
            } catch (err) {
              console.error('[Recording] Save failed:', err);
              message.error('录音文件保存失败，请重试');
              reject(err);
            }
          };
          reader.onerror = () => reject(new Error('FileReader error'));
          reader.readAsDataURL(blob);
        });

        // Stop all tracks
        streamRef.current?.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      };

      // 4. Start recording
      mediaRecorder.start(1000);

      // 5. Start real-time speech recognition (parallel to recording)
      startSpeechRecognition();

      setIsRecording(true);
      setTranscript('');
      message.success('🎙️ 录音已开始，AI 正在实时转写...');
    } catch (err: any) {
      console.error('[Recording] Start failed:', err);
      if (err?.name === 'NotAllowedError') {
        message.error('麦克风权限被拒绝，请在系统设置中允许访问麦克风');
      } else if (err?.name === 'NotFoundError') {
        message.error('未找到麦克风设备');
      } else {
        message.error(`录音启动失败: ${err?.message || err}`);
      }
    }
  };

  const handleStopRecording = async () => {
    try {
      // 1. Stop speech recognition
      stopSpeechRecognition();

      // 2. Stop MediaRecorder and wait for save
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        // Wait for file save to complete
        if (savePromiseRef.current) {
          await savePromiseRef.current;
        }
      }

      setIsRecording(false);
      setRecordingDuration(recordingElapsed);
      setFunasrTranscript(''); // reset FunASR transcript for new audio
      message.success(`录音已停止，时长 ${recordingFormatted}`);
    } catch (err) {
      console.error('[Recording] Stop failed:', err);
      message.error('录音停止失败');
    }
  };

  // ─── FunASR Transcription ───────────────────────────────────────────────────

  const handleFunasrTranscribe = async () => {
    const filePath = recordingFilePath || recordingFilePathRef.current;
    if (!filePath) {
      message.warning('请先录音，再使用 FunASR 转写');
      return;
    }
    if (!funasrServerUrl.trim()) {
      message.warning('请先配置 FunASR 服务器地址');
      setFunasrShowSettings(true);
      return;
    }

    setFunasrLoading(true);
    setFunasrTranscript('');
    try {
      const result = await ipc.invoke('meeting:funasrTranscribe', filePath, funasrServerUrl.trim());
      if (result.success && result.data) {
        const transcriptText = result.data as string;
        setFunasrTranscript(transcriptText);
        transcriptRef.current = transcriptText;
        setTranscript(transcriptText);
        message.success(`✅ FunASR 转写完成，共 ${transcriptText.length} 字`);

        // Auto-fill the content field if empty
        const currentContent = form.getFieldValue('content');
        if (!currentContent || !currentContent.trim()) {
          form.setFieldsValue({ content: transcriptText });
        }
      } else {
        message.error(result.error || 'FunASR 转写失败');
      }
    } catch (err: any) {
      console.error('[FunASR] Transcribe error:', err);
      message.error(`FunASR 转录出错: ${err?.message || err}`);
    } finally {
      setFunasrLoading(false);
    }
  };

  // ─── AI Summarize ───────────────────────────────────────────────────────

  const handleAiSummarize = async () => {
    // Use transcript if available, otherwise fall back to form content
    const formContent = form.getFieldValue('content');
    const transcriptText = transcriptRef.current || transcript;
    const content = transcriptText?.trim() || formContent;

    if (!content || !content.trim()) {
      message.warning('请先录音或填写会议内容，AI 才能进行总结');
      return;
    }

    // If we have transcript but no form content, auto-fill the content field
    if (transcriptText?.trim() && !formContent) {
      form.setFieldsValue({ content: transcriptText });
    }

    setAiLoading(true);
    setAiResult(null);
    try {
      const result = await ipc.invoke('meeting:aiSummarize', {
        content,
        agenda: form.getFieldValue('agenda') || '',
        title: form.getFieldValue('title') || '',
        transcript: transcriptText || undefined,
      });
      if (result.success && result.data) {
        setAiResult(result.data as unknown as MeetingSummary);
        message.success('AI 会议纪要生成完成');
      } else {
        message.error(result.error || 'AI 总结失败');
      }
    } catch {
      message.error('AI 总结失败');
    } finally {
      setAiLoading(false);
    }
  };

  // ─── Apply AI Results ──────────────────────────────────────────────────

  const applyAiSummary = () => {
    if (!aiResult) return;
    form.setFieldsValue({ agenda: aiResult.summary });
    message.success('AI 摘要已应用到"议程/目的"字段');
  };

  const applyAiResolutions = () => {
    if (!aiResult?.resolutions?.length) return;
    const existing = form.getFieldValue('resolutions') || [];
    const newRes = aiResult.resolutions.map((r) => ({
      content: r.content,
      responsible: r.responsible,
    }));
    form.setFieldsValue({ resolutions: [...existing, ...newRes] });
    message.success(`已合并 ${aiResult.resolutions.length} 条决议`);
  };

  const applyAiActionItems = () => {
    if (!aiResult?.actionItems?.length) return;
    const existing = form.getFieldValue('actionItems') || [];
    const newItems = aiResult.actionItems.map((a) => ({
      content: a.content,
      deadline: a.deadline ? dayjs(a.deadline) : undefined,
      responsible: a.responsible,
    }));
    form.setFieldsValue({ actionItems: [...existing, ...newItems] });
    message.success(`已合并 ${aiResult.actionItems.length} 条行动项`);
  };

  const applyAllAi = () => {
    applyAiSummary();
    applyAiResolutions();
    applyAiActionItems();
  };

  // ─── Table Columns ──────────────────────────────────────────────────────

  const columns = [
    {
      title: '会议标题',
      dataIndex: 'title',
      key: 'title',
      width: 260,
      ellipsis: true,
      render: (text: string, record: MeetingMinute) => (
        <a onClick={() => openDetailDrawer(record)} style={{ fontWeight: 500 }}>
          {text}
        </a>
      ),
    },
    {
      title: '会议日期',
      dataIndex: 'meetingDate',
      key: 'meetingDate',
      width: 130,
      render: (d: string) => d || '-',
    },
    {
      title: '主持人',
      dataIndex: 'host',
      key: 'host',
      width: 120,
      render: (text: string) => text || '-',
    },
    {
      title: '参会人数',
      key: 'attendeeCount',
      width: 100,
      render: (_: unknown, record: MeetingMinute) => (
        <Tag icon={<TeamOutlined />} color="blue">
          {(record.attendees?.length || 0)}
        </Tag>
      ),
    },
    {
      title: '所属项目',
      dataIndex: 'projectName',
      key: 'projectName',
      width: 160,
      ellipsis: true,
      render: (text: string) => text || '-',
    },
    {
      title: 'AI 总结',
      key: 'aiSummary',
      width: 90,
      align: 'center' as const,
      render: (_: unknown, record: MeetingMinute) =>
        record.aiSummary ? (
          <Tag color="purple" style={{ fontSize: 11 }}>已生成</Tag>
        ) : (
          <Tag style={{ fontSize: 11 }}>无</Tag>
        ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      fixed: 'right' as const,
      render: (_: unknown, record: MeetingMinute) => (
        <Space size={4}>
          <Tooltip title="查看详情">
            <Button type="link" size="small" icon={<FileTextOutlined />}
              onClick={() => openDetailDrawer(record)} style={{ padding: '4px 8px' }}>
              详情
            </Button>
          </Tooltip>
          <Tooltip title="编辑">
            <Button type="link" size="small" icon={<EditOutlined />}
              onClick={() => openEditDrawer(record)} style={{ padding: '4px 8px' }}>
              编辑
            </Button>
          </Tooltip>
          <Tooltip title="导出">
            <Button type="link" size="small" icon={<DownloadOutlined />}
              onClick={() => handleExport(record)} style={{ padding: '4px 8px' }}>
              导出
            </Button>
          </Tooltip>
          <Popconfirm title="确定删除此会议纪要？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
            <Button type="link" size="small" danger icon={<DeleteOutlined />} style={{ padding: '4px 8px' }}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // ─── Render: Create / Edit Form (inside Drawer) ────────────────────────

  const renderMeetingForm = () => (
    <Form form={form} layout="vertical" initialValues={{
      attendees: [], absentees: [], resolutions: [], actionItems: [],
    }}>
      {/* Section 1: Basic Info */}
      <Card title={<Space><CalendarOutlined />基本信息</Space>} size="small" style={{ marginBottom: 16 }}>
        <Row gutter={16}>
          <Col span={24}>
            <Form.Item name="title" label="会议标题" rules={[{ required: true, message: '请输入会议标题' }]}>
              <Input placeholder="请输入会议标题" />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}>
            <Form.Item name="meetingDate" label="会议日期" rules={[{ required: true, message: '请选择会议日期' }]}>
              <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" placeholder="选择日期" />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="meetingTime" label="会议时间">
              <Input placeholder="如：14:00 - 16:00" />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="location" label="会议地点">
              <Input placeholder="如：3楼会议室A" prefix={<EnvironmentOutlined style={{ color: '#bfbfbf' }} />} />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}>
            <Form.Item name="host" label="主持人">
              <Input placeholder="主持人姓名" prefix={<UserOutlined style={{ color: '#bfbfbf' }} />} />
            </Form.Item>
          </Col>
          <Col span={16}>
            <Form.Item name="projectId" label="关联项目">
              <Select placeholder="选择关联项目（可选）" allowClear showSearch optionFilterProp="label"
                options={projects.map((p) => ({ label: `${p.name} (${p.system})`, value: p.id }))} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      {/* Section 2: Participants */}
      <Card title={<Space><TeamOutlined />参会人员</Space>} size="small" style={{ marginBottom: 16 }}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="attendees" label="参会人员">
              <Select mode="tags" placeholder="输入姓名后按回车" tokenSeparators={[',']}
                suffixIcon={<TeamOutlined />} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="absentees" label="缺席人员">
              <Select mode="tags" placeholder="输入姓名后按回车" tokenSeparators={[',']} />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="distribution" label="分发范围">
              <Input placeholder="如：全体项目成员" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="recorder" label="记录人">
              <Input placeholder="记录人姓名" />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="reviewer" label="审核人">
              <Input placeholder="审核人姓名" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="approver" label="批准人">
              <Input placeholder="批准人姓名" />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      {/* Section 3: Content */}
      <Card title={<Space><FileTextOutlined />会议内容</Space>} size="small" style={{ marginBottom: 16 }}>
        <Form.Item name="agenda" label="议程 / 目的">
          <Input.TextArea rows={4} placeholder="请输入会议议程或目的" />
        </Form.Item>
        <Form.Item name="content" label="会议内容">
          <Input.TextArea rows={6} placeholder="请输入会议详细内容" />
        </Form.Item>
      </Card>

      {/* Section 4: Resolutions */}
      <Card
        title={<Space><CheckSquareOutlined />会议决议</Space>}
        size="small"
        style={{ marginBottom: 16 }}
        extra={
          <Button type="dashed" size="small" icon={<PlusOutlined />}
            onClick={() => {
              const list = form.getFieldValue('resolutions') || [];
              form.setFieldsValue({ resolutions: [...list, { content: '', responsible: '' }] });
            }}>
            添加决议
          </Button>
        }
      >
        <Form.List name="resolutions">
          {(fields, { remove }) => (
            <>
              {fields.length === 0 && <Empty description="暂无决议" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
              {fields.map(({ key, name, ...restField }, index) => (
                <Row key={key} gutter={8} align="middle" style={{ marginBottom: 8 }}>
                  <Col flex="40px" style={{ textAlign: 'center' }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>{index + 1}</Text>
                  </Col>
                  <Col flex="1">
                    <Form.Item {...restField} name={[name, 'content']} style={{ marginBottom: 0 }}>
                      <Input placeholder="决议内容" />
                    </Form.Item>
                  </Col>
                  <Col flex="180px">
                    <Form.Item {...restField} name={[name, 'responsible']} style={{ marginBottom: 0 }}>
                      <Input placeholder="责任部门/人" />
                    </Form.Item>
                  </Col>
                  <Col flex="40px">
                    <Button type="link" danger size="small" icon={<DeleteOutlined />}
                      onClick={() => remove(name)} />
                  </Col>
                </Row>
              ))}
            </>
          )}
        </Form.List>
      </Card>

      {/* Section 5: Action Items */}
      <Card
        title={<Space><ClockCircleOutlined />行动项</Space>}
        size="small"
        style={{ marginBottom: 16 }}
        extra={
          <Button type="dashed" size="small" icon={<PlusOutlined />}
            onClick={() => {
              const list = form.getFieldValue('actionItems') || [];
              form.setFieldsValue({ actionItems: [...list, { content: '', deadline: undefined, responsible: '' }] });
            }}>
            添加行动项
          </Button>
        }
      >
        <Form.List name="actionItems">
          {(fields, { remove }) => (
            <>
              {fields.length === 0 && <Empty description="暂无行动项" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
              {fields.map(({ key, name, ...restField }, index) => (
                <Row key={key} gutter={8} align="middle" style={{ marginBottom: 8 }}>
                  <Col flex="40px" style={{ textAlign: 'center' }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>{index + 1}</Text>
                  </Col>
                  <Col flex="1">
                    <Form.Item {...restField} name={[name, 'content']} style={{ marginBottom: 0 }}>
                      <Input placeholder="行动内容" />
                    </Form.Item>
                  </Col>
                  <Col flex="160px">
                    <Form.Item {...restField} name={[name, 'deadline']} style={{ marginBottom: 0 }}>
                      <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" placeholder="完成时间" />
                    </Form.Item>
                  </Col>
                  <Col flex="160px">
                    <Form.Item {...restField} name={[name, 'responsible']} style={{ marginBottom: 0 }}>
                      <Input placeholder="责任部门/人" />
                    </Form.Item>
                  </Col>
                  <Col flex="40px">
                    <Button type="link" danger size="small" icon={<DeleteOutlined />}
                      onClick={() => remove(name)} />
                  </Col>
                </Row>
              ))}
            </>
          )}
        </Form.List>
      </Card>

      {/* AI Summary Result */}
      {aiResult && (
        <Card
          title={<Space><RobotOutlined style={{ color: '#722ed1' }} />AI 智能总结结果</Space>}
          size="small"
          style={{ marginBottom: 16, border: '1px solid #d3adf7' }}
          extra={
            <Button type="primary" size="small" onClick={applyAllAi}>
              应用全部
            </Button>
          }
        >
          {/* Summary */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text strong>会议摘要</Text>
              <Button type="link" size="small" onClick={applyAiSummary}>应用到议程</Button>
            </div>
            <div style={{ background: '#f6f0ff', padding: 12, borderRadius: 6, fontSize: 13, lineHeight: 1.8 }}>
              {aiResult.summary}
            </div>
          </div>

          <Divider style={{ margin: '12px 0' }} />

          {/* AI Resolutions */}
          {aiResult.resolutions?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text strong>AI 生成的决议</Text>
                <Button type="link" size="small" onClick={applyAiResolutions}>合并到决议列表</Button>
              </div>
              <Table
                size="small" pagination={false} rowKey={(_, i) => String(i)}
                dataSource={aiResult.resolutions.map((r, i) => ({ ...r, seq: i + 1 }))}
                columns={[
                  { title: '序号', dataIndex: 'seq', width: 60 },
                  { title: '主要内容', dataIndex: 'content' },
                  { title: '责任部门/人', dataIndex: 'responsible', width: 160 },
                ]}
              />
            </div>
          )}

          {/* AI Action Items */}
          {aiResult.actionItems?.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text strong>AI 生成的行动项</Text>
                <Button type="link" size="small" onClick={applyAiActionItems}>合并到行动项列表</Button>
              </div>
              <Table
                size="small" pagination={false} rowKey={(_, i) => String(i)}
                dataSource={aiResult.actionItems.map((a, i) => ({ ...a, seq: i + 1 }))}
                columns={[
                  { title: '序号', dataIndex: 'seq', width: 60 },
                  { title: '行动内容', dataIndex: 'content' },
                  { title: '完成时间', dataIndex: 'deadline', width: 120 },
                  { title: '责任部门/人', dataIndex: 'responsible', width: 160 },
                ]}
              />
            </div>
          )}
        </Card>
      )}
    </Form>
  );

  // ─── Render: Detail View ────────────────────────────────────────────────

  const renderDetail = () => {
    if (!editingMeeting) return null;
    const m = editingMeeting;

    return (
      <div>
        {/* Basic Info */}
        <Card title={<Space><CalendarOutlined />基本信息</Space>} size="small" style={{ marginBottom: 16 }}>
          <Descriptions column={2} size="small" bordered>
            <Descriptions.Item label="会议标题" span={2}>
              <Text strong>{m.title}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="会议日期">{m.meetingDate || '-'}</Descriptions.Item>
            <Descriptions.Item label="会议时间">{m.meetingTime || '-'}</Descriptions.Item>
            <Descriptions.Item label="会议地点">{m.location || '-'}</Descriptions.Item>
            <Descriptions.Item label="主持人">{m.host || '-'}</Descriptions.Item>
            <Descriptions.Item label="关联项目" span={2}>{m.projectName || '-'}</Descriptions.Item>
          </Descriptions>
        </Card>

        {/* Participants */}
        <Card title={<Space><TeamOutlined />参会人员</Space>} size="small" style={{ marginBottom: 16 }}>
          <Row gutter={[16, 12]}>
            <Col span={12}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>参会人员</Text>
              <Space wrap size={[4, 4]}>
                {m.attendees?.length ? m.attendees.map((a) => <Tag key={a} color="blue">{a}</Tag>) : <Text type="secondary">无</Text>}
              </Space>
            </Col>
            <Col span={12}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>缺席人员</Text>
              <Space wrap size={[4, 4]}>
                {m.absentees?.length ? m.absentees.map((a) => <Tag key={a} color="orange">{a}</Tag>) : <Text type="secondary">无</Text>}
              </Space>
            </Col>
            <Col span={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>分发范围</Text>
              <div>{m.distribution || '-'}</div>
            </Col>
            <Col span={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>记录人</Text>
              <div>{m.recorder || '-'}</div>
            </Col>
            <Col span={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>审核人 / 批准人</Text>
              <div>{m.reviewer || '-'} / {m.approver || '-'}</div>
            </Col>
          </Row>
        </Card>

        {/* Content */}
        <Card title={<Space><FileTextOutlined />会议内容</Space>} size="small" style={{ marginBottom: 16 }}>
          <Descriptions column={1} size="small">
            <Descriptions.Item label="议程 / 目的">
              <div style={{ whiteSpace: 'pre-wrap' }}>{m.agenda || '-'}</div>
            </Descriptions.Item>
            <Descriptions.Item label="会议内容">
              <div style={{ whiteSpace: 'pre-wrap' }}>{m.content || '-'}</div>
            </Descriptions.Item>
          </Descriptions>
        </Card>

        {/* Resolutions */}
        <Card title="会议决议" size="small" style={{ marginBottom: 16 }}>
          {m.resolutions?.length ? (
            <Table
              size="small" pagination={false} rowKey={(_, i) => String(i)}
              dataSource={m.resolutions.map((r, i) => ({ ...r, seq: i + 1 }))}
              columns={[
                { title: '序号', dataIndex: 'seq', width: 60 },
                { title: '主要内容', dataIndex: 'content' },
                { title: '责任部门/人', dataIndex: 'responsible', width: 160 },
              ]}
            />
          ) : (
            <Empty description="暂无决议" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          )}
        </Card>

        {/* Action Items */}
        <Card title="行动项" size="small" style={{ marginBottom: 16 }}>
          {m.actionItems?.length ? (
            <Table
              size="small" pagination={false} rowKey={(_, i) => String(i)}
              dataSource={m.actionItems.map((a, i) => ({ ...a, seq: i + 1 }))}
              columns={[
                { title: '序号', dataIndex: 'seq', width: 60 },
                { title: '行动内容', dataIndex: 'content' },
                { title: '完成时间', dataIndex: 'deadline', width: 120 },
                { title: '责任部门/人', dataIndex: 'responsible', width: 160 },
              ]}
            />
          ) : (
            <Empty description="暂无行动项" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          )}
        </Card>

        {/* AI Summary */}
        {m.aiSummary && (
          <Card
            title={<Space><RobotOutlined style={{ color: '#722ed1' }} />AI 智能总结</Space>}
            size="small"
            style={{ marginBottom: 16, border: '1px solid #d3adf7' }}
          >
            <div style={{ background: '#f6f0ff', padding: 12, borderRadius: 6, fontSize: 13, lineHeight: 1.8, marginBottom: 12 }}>
              {m.aiSummary}
            </div>
            {m.aiResolutions?.length > 0 && (
              <>
                <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>AI 建议决议</Text>
                <Table
                  size="small" pagination={false} rowKey={(_, i) => String(i)}
                  dataSource={m.aiResolutions.map((r, i) => ({ ...r, seq: i + 1 }))}
                  columns={[
                    { title: '序号', dataIndex: 'seq', width: 60 },
                    { title: '主要内容', dataIndex: 'content' },
                    { title: '责任部门/人', dataIndex: 'responsible', width: 160 },
                  ]}
                />
              </>
            )}
            {m.aiActionItems?.length > 0 && (
              <>
                <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 8, marginTop: 12 }}>AI 建议行动项</Text>
                <Table
                  size="small" pagination={false} rowKey={(_, i) => String(i)}
                  dataSource={m.aiActionItems.map((a, i) => ({ ...a, seq: i + 1 }))}
                  columns={[
                    { title: '序号', dataIndex: 'seq', width: 60 },
                    { title: '行动内容', dataIndex: 'content' },
                    { title: '完成时间', dataIndex: 'deadline', width: 120 },
                    { title: '责任部门/人', dataIndex: 'responsible', width: 160 },
                  ]}
                />
              </>
            )}
          </Card>
        )}

        {/* Recording Info */}
        {m.recordingPath && (
          <Card title={<Space><AudioOutlined />录音信息</Space>} size="small" style={{ marginBottom: 16 }}>
            <Descriptions column={2} size="small">
              <Descriptions.Item label="录音文件">{m.recordingPath}</Descriptions.Item>
              <Descriptions.Item label="录音时长">
                {m.recordingDuration ? `${Math.floor(m.recordingDuration / 60)}分${m.recordingDuration % 60}秒` : '-'}
              </Descriptions.Item>
            </Descriptions>
          </Card>
        )}
      </div>
    );
  };

  // ─── Drawer Footer ──────────────────────────────────────────────────────

  const drawerTitle = drawerMode === 'create'
    ? '新建会议纪要'
    : drawerMode === 'edit'
      ? '编辑会议纪要'
      : '会议纪要详情';

  const drawerFooter = drawerMode === 'detail' && editingMeeting ? (
    <Space>
      <Button onClick={() => setDrawerOpen(false)}>关闭</Button>
      <Button icon={<EditOutlined />} onClick={() => openEditDrawer(editingMeeting)}>编辑</Button>
      <Button icon={<DownloadOutlined />} onClick={() => handleExport(editingMeeting)}>导出</Button>
      <Popconfirm title="确定删除此会议纪要？" onConfirm={() => { handleDelete(editingMeeting.id); setDrawerOpen(false); }} okText="确定" cancelText="取消">
        <Button danger icon={<DeleteOutlined />}>删除</Button>
      </Popconfirm>
    </Space>
  ) : (
    <Space>
      <Button onClick={() => setDrawerOpen(false)}>取消</Button>
      <Button type="primary" loading={submitting} onClick={handleSubmit}>
        {drawerMode === 'create' ? '创建' : '保存'}
      </Button>
    </Space>
  );

  // ─── Main Render ────────────────────────────────────────────────────────

  return (
    <div className="page-enter">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>
          <FileTextOutlined style={{ color: '#1677ff', marginRight: 8 }} />会议纪要
        </Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchMeetings}>刷新</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateDrawer}>
            新建会议
          </Button>
        </Space>
      </div>

      {/* Recording Bar — always visible at the top */}
      <Card
        size="small"
        style={{ marginBottom: 16, borderLeft: isRecording ? '3px solid #ff4d4f' : '3px solid #52c41a' }}
        styles={{ body: { padding: '10px 16px' } }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Space size={16} wrap>
            {isRecording ? (
              <Badge dot status="processing" color="red">
                <Tag color="red" icon={<AudioOutlined />} style={{ animation: 'pulse 1.5s ease-in-out infinite', fontSize: 13, padding: '4px 12px' }}>
                  录音中 {recordingFormatted}
                </Tag>
              </Badge>
            ) : (
              <Tag icon={<AudioMutedOutlined />} style={{ fontSize: 13, padding: '4px 12px' }}>
                未录音
              </Tag>
            )}
            {!isRecording ? (
              <Button type="primary" danger icon={<AudioOutlined />} onClick={handleStartRecording}>
                开始录音
              </Button>
            ) : (
              <Button icon={<AudioMutedOutlined />} onClick={handleStopRecording}>
                停止录音
              </Button>
            )}

            {/* FunASR Transcribe button — shown when a recording file exists and NOT currently recording */}
            {recordingFilePath && !isRecording && (
              <>
                <Button
                  icon={<SoundOutlined />}
                  loading={funasrLoading}
                  onClick={handleFunasrTranscribe}
                  style={{ borderColor: '#722ed1', color: '#722ed1' }}
                >
                  FunASR 转写
                </Button>
                <Tooltip title="配置 FunASR 服务器地址">
                  <Button
                    size="small"
                    icon={<SettingOutlined />}
                    type="text"
                    onClick={() => setFunasrShowSettings(!funasrShowSettings)}
                  />
                </Tooltip>
              </>
            )}

            {recordingFilePath && !isRecording && (
              <Text type="secondary" style={{ fontSize: 12 }}>文件: {recordingFilePath.split(/[/\\]/).pop()}</Text>
            )}
          </Space>
          <Tooltip title={transcript ? `已转写 ${transcript.length} 字，点击生成纪要` : '录音结束后点击生成 AI 会议纪要'}>
            <Button type="primary" icon={<RobotOutlined />} loading={aiLoading} onClick={handleAiSummarize}>
              AI 智能会议纪要 {transcript ? `(${transcript.length}字)` : ''}
            </Button>
          </Tooltip>
        </div>

        {/* FunASR server URL settings */}
        {funasrShowSettings && !isRecording && (
          <div style={{ marginTop: 10, padding: '8px 12px', background: '#f9f0ff', borderRadius: 6, border: '1px solid #d3adf7' }}>
            <Space align="center" style={{ width: '100%' }}>
              <Text strong style={{ fontSize: 12, whiteSpace: 'nowrap', color: '#722ed1' }}>FunASR 服务器：</Text>
              <Input
                size="small"
                placeholder="http://localhost:8080"
                value={funasrServerUrl}
                onChange={(e) => {
                  setFunasrServerUrl(e.target.value);
                  localStorage.setItem('funasr_server_url', e.target.value);
                }}
                style={{ width: 300 }}
                suffix={
                  <Tooltip title="默认为 http://localhost:8080，FunASR Docker 部署后可使用">
                    <span style={{ color: '#bfbfbf', cursor: 'help' }}>ⓘ</span>
                  </Tooltip>
                }
              />
              <Text type="secondary" style={{ fontSize: 11 }}>
                支持 HTTP 和 HTTPS
              </Text>
            </Space>
          </div>
        )}
      </Card>

      {/* Real-time transcription display (shown while recording or when FunASR result available) */}
      {(isRecording || funasrTranscript) && (
        <Card
          size="small"
          title={
            <Space>
              <SoundOutlined style={{ color: '#722ed1' }} />
              {isRecording
                ? (isTranscribing ? '🎤 实时语音转写中 (Web Speech API)' : '🎤 语音转写准备中...')
                : '📝 FunASR 转写结果'}
              {isTranscribing && <Badge status="processing" color="red" />}
            </Space>
          }
          style={{ marginBottom: 16, border: '1px solid #d3adf7', background: funasrTranscript ? '#f6ffed' : '#f6f0ff' }}
          styles={{ body: { padding: '12px 16px', minHeight: 80, maxHeight: 320, overflowY: 'auto', fontSize: 13, lineHeight: 1.8 } }}
          extra={
            <Space size={8}>
              {funasrLoading && <Tag color="processing">⏳ 转写中...</Tag>}
              {isRecording && (
                <Tag color={isTranscribing ? 'green' : 'default'} style={{ fontSize: 11 }}>
                  {isTranscribing ? '🎙️ 识别中' : speechApiSupported ? '⏳ 等待语音...' : '⚠️ 不支持语音识别'}
                </Tag>
              )}
              {funasrTranscript && (
                <Tag color="purple" style={{ fontSize: 11 }}>
                  FunASR · {funasrTranscript.length}字
                </Tag>
              )}
              {isRecording && (
                <Tag style={{ fontSize: 11 }}>
                  录音 {recordingFormatted}
                </Tag>
              )}
            </Space>
          }
        >
          {funasrTranscript ? (
            <div style={{ color: '#333', whiteSpace: 'pre-wrap' }}>
              {funasrTranscript}
            </div>
          ) : transcript ? (
            <div style={{ color: '#333', whiteSpace: 'pre-wrap' }}>
              {transcript}
              {isTranscribing && <span style={{ color: '#722ed1' }}>|</span>}
            </div>
          ) : (
            <div style={{ color: '#999', fontStyle: 'italic' }}>
              {speechApiSupported
                ? '正在监听，请开始说话...'
                : '当前浏览器不支持语音识别，录音将保存但无法实时转写。停止录音后可使用 FunASR 或 AI 智能会议纪要进行分析。'}
            </div>
          )}
        </Card>
      )}

      {/* Filters */}
      <Card size="small" style={{ marginBottom: 16, padding: '4px 8px', borderLeft: '3px solid #1677ff' }}>
        <Space wrap size={12} align="center">
          <Input
            placeholder="搜索会议标题"
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            value={searchTitle}
            onChange={(e) => setSearchTitle(e.target.value)}
            onPressEnter={() => { setPage(1); fetchMeetings(); }}
            allowClear
            style={{ width: 220 }}
          />
          <RangePicker
            value={dateRangeFilter as any}
            onChange={(dates) => setDateRangeFilter(dates as any)}
            format="YYYY-MM-DD"
            placeholder={['开始日期', '结束日期']}
          />
          <Select
            placeholder="筛选项目"
            value={projectFilter}
            onChange={(v) => { setProjectFilter(v); setPage(1); }}
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: 200 }}
            options={projects.map((p) => ({ label: `${p.name} (${p.system})`, value: p.id }))}
          />
          <Button type="primary" icon={<SearchOutlined />}
            onClick={() => { setPage(1); fetchMeetings(); }}>
            搜索
          </Button>
          <Button onClick={() => {
            setSearchTitle('');
            setDateRangeFilter(null);
            setProjectFilter(undefined);
            setPage(1);
          }}>
            重置
          </Button>
        </Space>
      </Card>

      {/* Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table
          columns={columns}
          dataSource={meetings}
          rowKey="id"
          loading={loading}
          scroll={{ x: 1100 }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50', '100'],
            showTotal: (t, range) => `${range[0]}-${range[1]} / 共 ${t} 条`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps); },
          }}
        />
      </Card>

      {/* Create / Edit / Detail Drawer */}
      <Drawer
        title={drawerTitle}
        placement="right"
        width="80%"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        footer={drawerFooter}
        destroyOnClose
        styles={{ body: { padding: '16px 24px', overflowY: 'auto' } }}
      >
        {drawerMode === 'detail' ? renderDetail() : renderMeetingForm()}
      </Drawer>
    </div>
  );
}