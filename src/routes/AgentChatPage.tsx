import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  ChevronLeft,
  Download,
  FileUp,
  Loader2,
  MessageSquarePlus,
  Send,
  Trash2,
} from "lucide-react";

import { getAgentById } from "@/data/agents";
import { loadAgentThreads, saveAgentThreads } from "@/data/chatStorage";
import { formatDateTime } from "@/lib/date";
import { newId } from "@/lib/id";
import { cn } from "@/lib/utils";
import type {
  AnalysisReport,
  AttachmentMeta,
  ChatMessage,
  ChatThread,
  WorkflowStep,
  WorkflowStepKey,
} from "@/types";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

const WORKFLOW_STEPS: Array<{ key: WorkflowStepKey; title: string }> = [
  { key: "gis_location", title: "GIS定位" },
  { key: "resource_analysis", title: "资源分析 Agent" },
  { key: "traffic_analysis", title: "交通分析" },
  { key: "market_analysis", title: "市场分析" },
  { key: "competitor_analysis", title: "竞品分析" },
  { key: "policy_compliance", title: "政策合规" },
  { key: "attachment_parsing", title: "附件解析" },
];

const SITE_SELECTION_AGENT_ID = "site-selection-planning";
const SITE_SELECTION_WELCOME_TEXT =
  "你好，我是选址与规划智能体，关于旅居项目的选址规划问题，来问问我吧~";

type TypedAssistantTask = {
  threadId: string;
  messageId: string;
  fullText: string;
  delayMs: number;
  tickMs: number;
  stepMin: number;
  stepMax: number;
  dedupeKey?: string;
};

type TypedAssistantState = {
  threadId: string;
  messageId: string;
  createdAt: string;
  fullText: string;
  text: string;
  dedupeKey?: string;
};

function randomInt(min: number, max: number) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

function createInitialSteps(): WorkflowStep[] {
  return WORKFLOW_STEPS.map((s) => ({
    key: s.key,
    title: s.title,
    status: "idle",
  }));
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    const id = window.setTimeout(() => resolve(), ms);
    if (!signal) return;
    if (signal.aborted) {
      window.clearTimeout(id);
      resolve();
      return;
    }
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(id);
        resolve();
      },
      { once: true },
    );
  });
}

function hashToNumber(input: string) {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function buildReport(params: {
  agentTitle: string;
  query: string;
  attachments: AttachmentMeta[];
  steps: WorkflowStep[];
}): AnalysisReport {
  const now = new Date().toISOString();
  const seed = hashToNumber(`${params.agentTitle}|${params.query}|${params.attachments.length}`);

  const factorNames = ["区位", "交通", "市场", "竞品", "政策", "资源", "可持续"];
  const factorScores = factorNames.map((name, idx) => {
    const raw = ((seed >> (idx * 3)) & 0xff) / 255;
    return { name, value: clamp(Math.round(55 + raw * 40), 40, 95) };
  });

  const demandTrend = Array.from({ length: 12 }).map((_, idx) => {
    const month = `${idx + 1}月`;
    const baseline = 80 + (seed % 17) * 2;
    const wave = Math.sin((idx / 12) * Math.PI * 2) * (10 + (seed % 7));
    const noise = ((seed >> (idx % 16)) & 0xf) - 8;
    return { month, demand: Math.round(clamp(baseline + wave + noise, 40, 140)) };
  });

  const attachmentLine =
    params.attachments.length > 0
      ? `附件已解析：${params.attachments.length} 个（${params.attachments
          .slice(0, 3)
          .map((a) => a.name)
          .join("、")}${params.attachments.length > 3 ? "…" : ""}）。`
      : "本次未上传附件，附件解析流程按默认口径执行。";

  const summary = [
    "本报告基于您提交的需求，通过GIS定位、资源与交通分析、市场与竞品研判、政策合规校验以及附件解析等步骤生成。",
    "结论侧重于可落地性：指标解释、风险点、可执行建议与下一步数据补充清单。",
    attachmentLine,
  ].join("\n");

  const sectionData = [
    {
      heading: "一、需求拆解与关键假设",
      body: [
        `- 智能体：${params.agentTitle}`,
        `- 用户问题：${params.query}`,
        "- 关键假设：若未提供具体城市/坐标，将以“候选区域 + 典型客群 + 可达性”作为默认分析口径。",
        "- 输出边界：当前为前端演示版，指标与图表为可复用的报告结构模板（后续可接真实数据与后端编排）。",
      ].join("\n"),
    },
    {
      heading: "二、选址/资源/交通综合研判",
      body: [
        "- GIS定位：对目标点位进行坐标解析、行政区划映射与POI聚合。",
        "- 资源分析：识别周边可用资源（公共服务、商业配套、产业/客群资源）并给出优势与短板。",
        "- 交通分析：以通勤/到达时间为核心，综合道路等级、公共交通覆盖与拥堵敏感性。",
        "",
        "建议：优先补充“目标客群画像 + 出行方式占比 + 预算区间”，以便将交通/市场维度从描述性分析升级为定量评分。",
      ].join("\n"),
    },
    {
      heading: "三、市场容量与竞品格局",
      body: [
        "- 市场分析：以需求趋势、客群结构与价格带为主轴，输出潜在市场空间与季节性特征。",
        "- 竞品分析：识别3–5个核心竞品，比较其价格、口碑、距离与配套差异，形成可复制/可规避策略清单。",
        "",
        "建议：将竞品清单按“直接竞品 / 替代竞品 / 高端标杆”分组，避免策略误配。",
      ].join("\n"),
    },
    {
      heading: "四、政策合规与风险提示",
      body: [
        "- 政策合规：对用地性质、行业准入、环保与消防等常见条目做预检。",
        "- 风险提示：在缺少红线/规划/环评等附件时，优先标注“需要进一步核实”的条目并给出补件清单。",
        "",
        "建议：若您提供规划条件、用地红线或环评摘要，合规模块可输出更细颗粒度的“条款-证据-整改建议”。",
      ].join("\n"),
    },
    {
      heading: "五、结论与行动清单（Next Actions）",
      body: [
        "1) 补全输入：城市/坐标/候选点位列表、目标客群、预算与开业时间。",
        "2) 数据采集：竞品房价与入住率、周边POI密度、通勤时间分布、政策条款摘要。",
        "3) 输出升级：将各维度评分权重可配置，形成“多点位对比 + 可解释性”报告。",
      ].join("\n"),
    },
  ];

  return {
    id: newId("report"),
    createdAt: now,
    title: "综合分析报告",
    summary,
    sections: sectionData,
    charts: {
      factorScores,
      demandTrend,
    },
  };
}

function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function reportToMarkdown(params: {
  agentTitle: string;
  query: string;
  createdAt: string;
  steps: WorkflowStep[];
  report: AnalysisReport;
}) {
  const lines: string[] = [];
  lines.push(`# ${params.report.title}`);
  lines.push("");
  lines.push(`- 智能体：${params.agentTitle}`);
  lines.push(`- 生成时间：${formatDateTime(params.createdAt)}`);
  lines.push(`- 用户问题：${params.query}`);
  lines.push("");
  lines.push("## 执行流程");
  for (const step of params.steps) {
    const mark = step.status === "done" ? "✅" : step.status === "running" ? "⏳" : "☑️";
    lines.push(`- ${mark} ${step.title}`);
  }
  lines.push("");
  lines.push("## 摘要");
  lines.push(params.report.summary);
  lines.push("");
  for (const sec of params.report.sections) {
    lines.push(`## ${sec.heading}`);
    lines.push(sec.body);
    lines.push("");
  }
  lines.push("## 图表数据（Factor Scores）");
  lines.push("");
  lines.push("| 维度 | 分数 |");
  lines.push("|---|---:|");
  for (const p of params.report.charts.factorScores) {
    lines.push(`| ${p.name} | ${p.value} |`);
  }
  lines.push("");
  lines.push("## 图表数据（Demand Trend）");
  lines.push("");
  lines.push("| 月份 | 指数 |");
  lines.push("|---|---:|");
  for (const p of params.report.charts.demandTrend) {
    lines.push(`| ${p.month} | ${p.demand} |`);
  }
  lines.push("");
  return lines.join("\n");
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[88%] rounded-2xl px-4 py-3 text-sm shadow-sm",
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-secondary text-secondary-foreground",
        )}
      >
        <div className="whitespace-pre-wrap leading-relaxed">{message.content}</div>
        {message.attachments && message.attachments.length > 0 ? (
          <div className={cn("mt-2 space-y-1 text-xs", isUser ? "text-primary-foreground/90" : "text-secondary-foreground/80")}>
            {message.attachments.map((a) => (
              <div key={a.id} className="flex items-center gap-2">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                <span className="truncate">{a.name}</span>
                <span className="opacity-70">({Math.max(1, Math.round(a.size / 1024))} KB)</span>
              </div>
            ))}
          </div>
        ) : null}
        <div className={cn("mt-2 text-[11px] opacity-70", isUser ? "text-primary-foreground/80" : "text-secondary-foreground/70")}>
          {formatDateTime(message.createdAt)}
        </div>
      </div>
    </div>
  );
}

function TypingBubble({ text, createdAt }: { text: string; createdAt: string }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[88%] rounded-2xl bg-secondary px-4 py-3 text-sm text-secondary-foreground shadow-sm">
        <div className="whitespace-pre-wrap leading-relaxed">
          {text}
          <span className="ml-0.5 inline-block animate-pulse">▍</span>
        </div>
        <div className="mt-2 text-[11px] text-secondary-foreground/70">
          {formatDateTime(createdAt)}
        </div>
      </div>
    </div>
  );
}

function WorkflowRunPanel({
  steps,
  createdAt,
  query,
}: {
  steps: WorkflowStep[];
  createdAt: string;
  query: string;
}) {
  const finishedCount = steps.filter((s) => s.status === "done").length;
  const running = steps.find((s) => s.status === "running");
  const progress = Math.round((finishedCount / steps.length) * 100);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">业务流程</CardTitle>
        <CardDescription className="line-clamp-2">
          {running ? (
            <span>
              已收到 query，正在执行：<span className="font-medium text-foreground">{running.title}</span>
            </span>
          ) : finishedCount === steps.length ? (
            <span>流程已完成，可查看分析报告并导出。</span>
          ) : (
            <span>等待任务启动。</span>
          )}
        </CardDescription>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">进度：{progress}%</Badge>
          <Badge variant="outline">触发：{formatDateTime(createdAt)}</Badge>
        </div>
        <div className="mt-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Query：</span>
          <span className="line-clamp-2">{query}</span>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-2">
          {steps.map((step) => (
            <div key={step.key} className="flex items-start gap-2">
              {step.status === "running" ? (
                <Loader2 className="mt-0.5 size-4 animate-spin text-primary" />
              ) : (
                <CheckCircle2
                  className={cn(
                    "mt-0.5 size-4",
                    step.status === "done"
                      ? "text-emerald-600"
                      : "text-muted-foreground",
                  )}
                />
              )}
              <div className="min-w-0 flex-1">
                <div
                  className={cn(
                    "text-sm",
                    step.status === "done"
                      ? "text-foreground"
                      : step.status === "running"
                        ? "text-foreground"
                        : "text-muted-foreground",
                  )}
                >
                  {step.title}
                </div>
                {step.detail ? (
                  <div className="text-xs text-muted-foreground">{step.detail}</div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function ReportPanel({
  agentTitle,
  query,
  runCreatedAt,
  steps,
  report,
}: {
  agentTitle: string;
  query: string;
  runCreatedAt: string;
  steps: WorkflowStep[];
  report: AnalysisReport;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-base">{report.title}</CardTitle>
            <CardDescription>生成时间：{formatDateTime(report.createdAt)}</CardDescription>
          </div>
          <div className="no-print flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              title="将打开浏览器打印对话框，可选择“另存为 PDF”"
              onClick={() => window.print()}
            >
              <Download className="size-4" />
              导出 PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const md = reportToMarkdown({
                  agentTitle,
                  query,
                  createdAt: report.createdAt,
                  steps,
                  report,
                });
                downloadTextFile("analysis-report.md", md, "text/markdown;charset=utf-8");
              }}
            >
              <Download className="size-4" />
              导出 Markdown
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                downloadTextFile(
                  "analysis-report.json",
                  JSON.stringify(
                    { agentTitle, query, runCreatedAt, steps, report },
                    null,
                    2,
                  ),
                  "application/json;charset=utf-8",
                );
              }}
            >
              <Download className="size-4" />
              导出 JSON
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {report.summary}
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card className="shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">多维评分（示例）</CardTitle>
              <CardDescription>用于展示报告结构；后续可接入真实指标。</CardDescription>
            </CardHeader>
            <CardContent className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.charts.factorScores}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} domain={[0, 100]} />
                  <Tooltip />
                  <Bar dataKey="value" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">需求趋势（示例）</CardTitle>
              <CardDescription>按月展示“需求指数”的相对变化。</CardDescription>
            </CardHeader>
            <CardContent className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.charts.demandTrend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="demand"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          {report.sections.map((sec) => (
            <div key={sec.heading}>
              <div className="text-sm font-semibold">{sec.heading}</div>
              <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                {sec.body}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AgentChatPage() {
  const { agentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const agent = agentId ? getAgentById(agentId) : undefined;
  const [threads, setThreads] = useState<ChatThread[]>(() =>
    agentId ? loadAgentThreads(agentId) : [],
  );
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const runControllersRef = useRef<Record<string, AbortController | undefined>>({});
  const typedAssistantQueuesRef = useRef<Record<string, TypedAssistantTask[]>>({});
  const typedAssistantTimersRef = useRef<
    Record<string, { timeoutId?: number; intervalId?: number } | undefined>
  >({});
  const [typedAssistantByThread, setTypedAssistantByThread] = useState<
    Record<string, TypedAssistantState | undefined>
  >({});

  const makeNewThread = (targetAgentId: string, now = new Date().toISOString()): ChatThread => {
    return {
      id: newId("thread"),
      agentId: targetAgentId,
      title: "新会话",
      createdAt: now,
      updatedAt: now,
      messages: [],
      lastRun: {
        id: newId("run"),
        query: "",
        createdAt: now,
        steps: createInitialSteps(),
      },
    };
  };

  const startNewThreadFromHome =
    !!(location.state as { from?: string; newThread?: boolean } | null)?.newThread &&
    (location.state as { from?: string; newThread?: boolean } | null)?.from === "home";

  const sortedThreads = useMemo(() => {
    return [...threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [threads]);

  const activeThread = useMemo(() => {
    if (!activeThreadId) return undefined;
    return threads.find((t) => t.id === activeThreadId);
  }, [threads, activeThreadId]);

  const setThreadsWithPersist = (updater: (prev: ChatThread[]) => ChatThread[]) => {
    setThreads((prev) => {
      const next = updater(prev);
      if (agentId) saveAgentThreads(agentId, next);
      return next;
    });
  };

  const clearTypedAssistantForThread = (
    threadId: string,
    opts?: { clearQueue?: boolean },
  ) => {
    const timers = typedAssistantTimersRef.current[threadId];
    if (timers?.timeoutId) window.clearTimeout(timers.timeoutId);
    if (timers?.intervalId) window.clearInterval(timers.intervalId);
    delete typedAssistantTimersRef.current[threadId];

    if (opts?.clearQueue !== false) {
      delete typedAssistantQueuesRef.current[threadId];
    }

    setTypedAssistantByThread((prev) => {
      if (!prev[threadId]) return prev;
      const next = { ...prev };
      delete next[threadId];
      return next;
    });
  };

  const commitAssistantMessage = (params: {
    threadId: string;
    messageId: string;
    createdAt: string;
    content: string;
  }) => {
    setThreadsWithPersist((prev) =>
      prev.map((t) => {
        if (t.id !== params.threadId) return t;
        if (t.messages.some((m) => m.id === params.messageId)) return t;

        const msg: ChatMessage = {
          id: params.messageId,
          role: "assistant",
          createdAt: params.createdAt,
          content: params.content,
        };

        const nextUpdatedAt =
          t.updatedAt.localeCompare(params.createdAt) > 0
            ? t.updatedAt
            : params.createdAt;

        return {
          ...t,
          updatedAt: nextUpdatedAt,
          messages: [...t.messages, msg],
        };
      }),
    );
  };

  const startNextTypedAssistantMessage = (threadId: string) => {
    if (typedAssistantTimersRef.current[threadId]) return;
    const queue = typedAssistantQueuesRef.current[threadId];
    if (!queue || queue.length === 0) return;

    const task = queue.shift();
    if (!task) return;

    const timeoutId = window.setTimeout(() => {
      const createdAt = new Date().toISOString();
      let idx = 0;

      setTypedAssistantByThread((prev) => ({
        ...prev,
        [threadId]: {
          threadId,
          messageId: task.messageId,
          createdAt,
          fullText: task.fullText,
          text: "",
          dedupeKey: task.dedupeKey,
        },
      }));

      const intervalId = window.setInterval(() => {
        idx = Math.min(
          task.fullText.length,
          idx + randomInt(task.stepMin, task.stepMax),
        );
        const nextText = task.fullText.slice(0, idx);

        setTypedAssistantByThread((prev) => {
          const current = prev[threadId];
          if (!current || current.messageId !== task.messageId) return prev;
          return {
            ...prev,
            [threadId]: {
              ...current,
              text: nextText,
            },
          };
        });

        if (idx >= task.fullText.length) {
          window.clearInterval(intervalId);
          delete typedAssistantTimersRef.current[threadId];

          setTypedAssistantByThread((prev) => {
            if (!prev[threadId]) return prev;
            const next = { ...prev };
            delete next[threadId];
            return next;
          });

          commitAssistantMessage({
            threadId,
            messageId: task.messageId,
            createdAt,
            content: task.fullText,
          });

          startNextTypedAssistantMessage(threadId);
        }
      }, task.tickMs);

      typedAssistantTimersRef.current[threadId] = { timeoutId, intervalId };
    }, task.delayMs);

    typedAssistantTimersRef.current[threadId] = { timeoutId };
  };

  const enqueueTypedAssistantMessage = (
    task: Omit<TypedAssistantTask, "messageId"> & { messageId?: string },
  ) => {
    const messageId = task.messageId ?? newId("msg");

    if (task.dedupeKey) {
      const active = typedAssistantByThread[task.threadId];
      if (active?.dedupeKey === task.dedupeKey) return;
      const queued = typedAssistantQueuesRef.current[task.threadId]?.some(
        (t) => t.dedupeKey === task.dedupeKey,
      );
      if (queued) return;
    }

    const queue = typedAssistantQueuesRef.current[task.threadId] ?? [];
    queue.push({
      threadId: task.threadId,
      messageId,
      fullText: task.fullText,
      delayMs: task.delayMs,
      tickMs: task.tickMs,
      stepMin: task.stepMin,
      stepMax: task.stepMax,
      dedupeKey: task.dedupeKey,
    });
    typedAssistantQueuesRef.current[task.threadId] = queue;
    startNextTypedAssistantMessage(task.threadId);
  };

  const deleteThread = (threadId: string) => {
    const target = threads.find((t) => t.id === threadId);
    if (!target) return;

    const title = target.title?.trim() ? target.title.trim() : "未命名会话";
    const ok = window.confirm(`确定删除会话「${title}」？\n此操作不可恢复。`);
    if (!ok) return;

    runControllersRef.current[threadId]?.abort();
    delete runControllersRef.current[threadId];
    clearTypedAssistantForThread(threadId);

    let nextThreads = threads.filter((t) => t.id !== threadId);
    let nextActiveThreadId = activeThreadId;

    if (activeThreadId === threadId) {
      nextActiveThreadId = nextThreads[0]?.id ?? null;
    }

    if (nextThreads.length === 0 && agentId) {
      const thread = makeNewThread(agentId);
      nextThreads = [thread];
      nextActiveThreadId = thread.id;
    }

    setThreads(nextThreads);
    if (agentId) saveAgentThreads(agentId, nextThreads);
    setActiveThreadId(nextActiveThreadId);
  };

  useEffect(() => {
    if (!agentId) return;
    const loaded = loadAgentThreads(agentId);
    if (loaded.length === 0) {
      const thread = makeNewThread(agentId);
      setThreads([thread]);
      saveAgentThreads(agentId, [thread]);
      setActiveThreadId(thread.id);
      setDraft("");
      setPendingFiles([]);
      if (startNewThreadFromHome) {
        navigate(location.pathname, { replace: true, state: null });
      }
      return;
    }

    if (startNewThreadFromHome) {
      const thread = makeNewThread(agentId);
      const next = [thread, ...loaded];
      setThreads(next);
      saveAgentThreads(agentId, next);
      setActiveThreadId(thread.id);
      setDraft("");
      setPendingFiles([]);
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    setThreads(loaded);
    setActiveThreadId(loaded[0]?.id ?? null);
    setDraft("");
    setPendingFiles([]);
  }, [agentId, startNewThreadFromHome, navigate, location.pathname]);

  useEffect(() => {
    return () => {
      Object.values(runControllersRef.current).forEach((c) => c?.abort());
      Object.values(typedAssistantTimersRef.current).forEach((timers) => {
        if (timers?.timeoutId) window.clearTimeout(timers.timeoutId);
        if (timers?.intervalId) window.clearInterval(timers.intervalId);
      });
    };
  }, []);

  useEffect(() => {
    if (!agent || !agent.enabled) return;
    if (agent.id !== SITE_SELECTION_AGENT_ID) return;
    if (!activeThread) return;
    if (activeThread.messages.length > 0) return;

    enqueueTypedAssistantMessage({
      threadId: activeThread.id,
      fullText: SITE_SELECTION_WELCOME_TEXT,
      delayMs: 500,
      tickMs: 45,
      stepMin: 1,
      stepMax: 2,
      dedupeKey: "welcome",
    });
  }, [agent, activeThread?.id, activeThread?.messages.length]);

  const createThread = () => {
    if (!agentId) return;
    const thread = makeNewThread(agentId);

    setThreadsWithPersist((prev) => [thread, ...prev]);
    setActiveThreadId(thread.id);
    setDraft("");
    setPendingFiles([]);
  };

  const updateThread = (threadId: string, updater: (t: ChatThread) => ChatThread) => {
    setThreadsWithPersist((prev) =>
      prev.map((t) => (t.id === threadId ? updater(t) : t)),
    );
  };

  const runWorkflow = async (params: {
    threadId: string;
    runId: string;
    query: string;
    attachments: AttachmentMeta[];
    agentTitle: string;
  }) => {
    const controller = new AbortController();
    const prev = runControllersRef.current[params.threadId];
    prev?.abort();
    runControllersRef.current[params.threadId] = controller;

    const setStepStatus = (key: WorkflowStepKey, patch: Partial<WorkflowStep>) => {
      updateThread(params.threadId, (t) => {
        if (!t.lastRun || t.lastRun.id !== params.runId) return t;
        const steps = t.lastRun.steps.map((s) => (s.key === key ? { ...s, ...patch } : s));
        return { ...t, lastRun: { ...t.lastRun, steps } };
      });
    };

    const markAllIdle = () => {
      updateThread(params.threadId, (t) => {
        if (!t.lastRun || t.lastRun.id !== params.runId) return t;
        return {
          ...t,
          lastRun: {
            ...t.lastRun,
            steps: createInitialSteps(),
            report: undefined,
          },
        };
      });
    };

    markAllIdle();

    for (const step of WORKFLOW_STEPS) {
      if (controller.signal.aborted) return;
      const startedAt = new Date().toISOString();
      setStepStatus(step.key, {
        status: "running",
        startedAt,
        detail: "正在运行…",
      });

      const durationMs = step.key === "attachment_parsing" ? 850 : 1100;
      await sleep(durationMs, controller.signal);
      if (controller.signal.aborted) return;

      const finishedAt = new Date().toISOString();
      let detail = "已完成。";
      if (step.key === "gis_location") detail = "坐标解析与行政区划映射完成。";
      if (step.key === "resource_analysis") detail = "周边资源聚合与优势短板提取完成。";
      if (step.key === "traffic_analysis") detail = "通达性与拥堵敏感性分析完成。";
      if (step.key === "market_analysis") detail = "市场容量与趋势研判完成。";
      if (step.key === "competitor_analysis") detail = "竞品清单与对标维度提取完成。";
      if (step.key === "policy_compliance") detail = "合规要点预检完成。";
      if (step.key === "attachment_parsing") {
        detail =
          params.attachments.length > 0
            ? `已解析 ${params.attachments.length} 个附件。`
            : "未上传附件，按默认口径执行。";
      }

      setStepStatus(step.key, { status: "done", finishedAt, detail });
    }

    if (controller.signal.aborted) return;

    updateThread(params.threadId, (t) => {
      if (!t.lastRun || t.lastRun.id !== params.runId) return t;
      const report = buildReport({
        agentTitle: params.agentTitle,
        query: params.query,
        attachments: params.attachments,
        steps: t.lastRun.steps.map((s) => ({ ...s, status: "done" })),
      });
      return {
        ...t,
        updatedAt: report.createdAt,
        lastRun: {
          ...t.lastRun,
          steps: t.lastRun.steps.map((s) => ({ ...s, status: "done" })),
          report,
        },
      };
    });

    enqueueTypedAssistantMessage({
      threadId: params.threadId,
      fullText: "分析报告已生成：你可以在右侧查看报告与图表，并选择导出格式。",
      delayMs: 0,
      tickMs: 32,
      stepMin: 1,
      stepMax: 2,
    });
  };

  const handleSend = async () => {
    if (!agentId || !agent) return;
    if (!activeThread) return;
    const text = draft.trim();
    if (!text) return;

    const now = new Date().toISOString();
    const attachments: AttachmentMeta[] = pendingFiles.map((f) => ({
      id: newId("att"),
      name: f.name,
      size: f.size,
      type: f.type,
    }));

    const runId = newId("run");
    const userMessage: ChatMessage = {
      id: newId("msg"),
      role: "user",
      createdAt: now,
      content: text,
      attachments: attachments.length > 0 ? attachments : undefined,
    };

    updateThread(activeThread.id, (t) => {
      const nextTitle = t.title === "新会话" ? text.slice(0, 16) : t.title;
      return {
        ...t,
        title: nextTitle,
        updatedAt: now,
        messages: [...t.messages, userMessage],
        lastRun: {
          id: runId,
          query: text,
          createdAt: now,
          steps: createInitialSteps(),
          report: undefined,
        },
      };
    });

    enqueueTypedAssistantMessage({
      threadId: activeThread.id,
      fullText:
        "已收到你的 query，正在运行：GIS定位、资源分析 Agent、交通分析、市场分析、竞品分析、政策合规、附件解析。",
      delayMs: 0,
      tickMs: 32,
      stepMin: 1,
      stepMax: 2,
    });

    setDraft("");
    setPendingFiles([]);

    await runWorkflow({
      threadId: activeThread.id,
      runId,
      query: text,
      attachments,
      agentTitle: agent.title,
    });
  };

  const messageEndRef = useRef<HTMLDivElement | null>(null);
  const activeTyping = activeThreadId
    ? typedAssistantByThread[activeThreadId]
    : undefined;
  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length]);
  useEffect(() => {
    if (!activeTyping) return;
    messageEndRef.current?.scrollIntoView({ behavior: "auto" });
  }, [activeTyping?.text, activeThreadId]);

  if (!agentId) {
    return <div className="p-6">缺少 agentId。</div>;
  }

  if (!agent) {
    return (
      <div className="min-h-screen p-6">
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="text-lg font-semibold">未找到该智能体</div>
          <Button variant="outline" onClick={() => navigate("/")}>
            返回首页
          </Button>
        </div>
      </div>
    );
  }

  if (!agent.enabled) {
    return (
      <div className="min-h-screen">
        <header className="no-print border-b bg-background/70 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-4">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
              返回
            </Link>
            <Separator orientation="vertical" className="mx-1 h-6" />
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10">
                <AvatarFallback
                  className={cn(
                    "text-sm font-bold text-white",
                    "bg-gradient-to-br",
                    agent.theme.from,
                    agent.theme.to,
                  )}
                >
                  {agent.avatarLabel}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="truncate text-base font-semibold">{agent.title}</div>
                  <Badge variant="outline">{agent.disabledReason ?? "暂不可用"}</Badge>
                </div>
                <div className="text-sm text-muted-foreground line-clamp-2">
                  {agent.description}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-4 py-10">
          <Card>
            <CardHeader>
              <CardTitle>该智能体暂未开放</CardTitle>
              <CardDescription>
                当前仅开放「选址与规划智能体」用于业务流程演示与报告导出。
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => navigate("/")}>
                返回首页
              </Button>
              <Button onClick={() => navigate("/agents/site-selection-planning")}>
                去「选址与规划智能体」
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="no-print border-b bg-background/70 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center gap-4 px-4 py-4">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" />
            返回
          </Link>
          <Separator orientation="vertical" className="mx-1 h-6" />
          <div className="flex items-center gap-3">
            <Avatar className="h-10 w-10">
              <AvatarFallback
                className={cn(
                  "text-sm font-bold text-white",
                  "bg-gradient-to-br",
                  agent.theme.from,
                  agent.theme.to,
                )}
              >
                {agent.avatarLabel}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="truncate text-base font-semibold">{agent.title}</div>
                <Badge variant="secondary">{agent.version}</Badge>
              </div>
              <div className="text-sm text-muted-foreground line-clamp-2">
                {agent.description}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="agent-chat-layout mx-auto grid max-w-[1400px] grid-cols-1 gap-4 px-4 py-4 lg:grid-cols-[280px_1fr_420px]">
        <aside className="no-print rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-2 p-3">
            <div className="text-sm font-semibold">历史记录</div>
            <Button size="sm" variant="outline" onClick={createThread}>
              <MessageSquarePlus className="size-4" />
              新建
            </Button>
          </div>
          <Separator />
          <ScrollArea className="h-[calc(100vh-190px)]">
            <div className="p-2">
              {sortedThreads.length === 0 ? (
                <div className="p-3 text-sm text-muted-foreground">暂无会话</div>
              ) : (
                <div className="space-y-1">
                  {sortedThreads.map((t) => (
                    <div key={t.id} className="group flex items-stretch gap-1">
                      <button
                        type="button"
                        className={cn(
                          "flex-1 rounded-lg px-3 py-2 text-left transition",
                          "hover:bg-accent",
                          t.id === activeThreadId
                            ? "bg-accent text-accent-foreground"
                            : "text-foreground",
                        )}
                        onClick={() => setActiveThreadId(t.id)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">
                              {t.title || "（未命名会话）"}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-muted-foreground">
                              {t.messages[t.messages.length - 1]?.content ?? "无消息"}
                            </div>
                          </div>
                          <div className="shrink-0 text-xs text-muted-foreground">
                            {formatDateTime(t.updatedAt)}
                          </div>
                        </div>
                      </button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={cn(
                          "h-auto w-8 self-stretch",
                          "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                        )}
                        aria-label="删除会话"
                        title="删除会话"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          deleteThread(t.id);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>
        </aside>

        <section className="no-print rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-3 p-3">
            <div className="text-sm font-semibold">对话</div>
            <div className="text-xs text-muted-foreground">
              {activeThread ? `会话更新时间：${formatDateTime(activeThread.updatedAt)}` : "未选择会话"}
            </div>
          </div>
          <Separator />
	          <ScrollArea className="h-[calc(100vh-260px)]">
	            <div className="space-y-3 p-4">
	              {activeThread?.messages.map((m) => <MessageBubble key={m.id} message={m} />)}
	              {activeThread && activeTyping && activeTyping.threadId === activeThread.id ? (
	                <TypingBubble text={activeTyping.text} createdAt={activeTyping.createdAt} />
	              ) : null}
	              <div ref={messageEndRef} />
	            </div>
	          </ScrollArea>
          <Separator />

          <div className="p-3">
            <div className="flex flex-col gap-2">
              {pendingFiles.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  {pendingFiles.map((f) => (
                    <button
                      key={`${f.name}_${f.size}_${f.lastModified}`}
                      type="button"
                      className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-accent"
                      onClick={() =>
                        setPendingFiles((prev) =>
                          prev.filter(
                            (x) =>
                              !(x.name === f.name && x.size === f.size && x.lastModified === f.lastModified),
                          ),
                        )
                      }
                      title="点击移除附件"
                    >
                      {f.name}
                    </button>
                  ))}
                  <div className="text-xs text-muted-foreground">
                    点击附件可移除（演示版仅保存元数据）
                  </div>
                </div>
              ) : null}

              <div className="flex items-end gap-2">
                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="输入你的问题 / 需求…（Enter 发送，Shift+Enter 换行）"
                  className="min-h-[44px] resize-none"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />

                <div className="flex flex-col gap-2">
                  <label className="inline-flex">
                    <Input
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        if (files.length === 0) return;
                        setPendingFiles((prev) => [...prev, ...files]);
                        e.currentTarget.value = "";
                      }}
                    />
                    <Button size="icon" variant="outline" aria-label="上传附件">
                      <FileUp className="size-4" />
                    </Button>
                  </label>
                  <Button
                    size="icon"
                    onClick={handleSend}
                    disabled={!activeThread || draft.trim().length === 0}
                    aria-label="发送"
                  >
                    <Send className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="text-xs text-muted-foreground">
                提示：这是前端原型，流程与图表为模拟数据；后续可接入真实Agent编排与数据源。
              </div>
            </div>
          </div>
        </section>

        <aside className="agent-chat-report space-y-4">
          <div className="no-print">
            {activeThread?.lastRun ? (
              <WorkflowRunPanel
                steps={activeThread.lastRun.steps}
                createdAt={activeThread.lastRun.createdAt}
                query={activeThread.lastRun.query || "（尚未发起）"}
              />
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">业务流程</CardTitle>
                  <CardDescription>发送 query 后将显示流程执行状态。</CardDescription>
                </CardHeader>
              </Card>
            )}
          </div>

          {activeThread?.lastRun?.report ? (
            <ReportPanel
              agentTitle={agent.title}
              query={activeThread.lastRun.query}
              runCreatedAt={activeThread.lastRun.createdAt}
              steps={activeThread.lastRun.steps}
              report={activeThread.lastRun.report}
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">分析报告</CardTitle>
                <CardDescription>
                  业务流程全部完成后，将自动生成包含文字与图表的报告，并提供导出选项。
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </aside>
      </main>
    </div>
  );
}
