export type Agent = {
  id: string;
  title: string;
  description: string;
  version: string;
  createdAt: string; // ISO date-time
  avatarLabel: string;
  enabled: boolean;
  disabledReason?: string;
  theme: {
    from: string; // tailwind color class, e.g. from-sky-500
    to: string; // tailwind color class, e.g. to-indigo-500
  };
};

export type ChatRole = "user" | "assistant" | "system";

export type AttachmentMeta = {
  id: string;
  name: string;
  size: number;
  type: string;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  createdAt: string; // ISO date-time
  content: string;
  attachments?: AttachmentMeta[];
};

export type WorkflowStepKey =
  | "gis_location"
  | "resource_analysis"
  | "traffic_analysis"
  | "market_analysis"
  | "competitor_analysis"
  | "policy_compliance"
  | "attachment_parsing";

export type WorkflowStepStatus = "idle" | "running" | "done";

export type WorkflowStep = {
  key: WorkflowStepKey;
  title: string;
  status: WorkflowStepStatus;
  startedAt?: string;
  finishedAt?: string;
  detail?: string;
};

export type ReportChartDataPoint = {
  name: string;
  value: number;
};

export type AnalysisReport = {
  id: string;
  createdAt: string; // ISO date-time
  title: string;
  summary: string;
  sections: Array<{
    heading: string;
    body: string;
  }>;
  charts: {
    factorScores: ReportChartDataPoint[];
    demandTrend: Array<{ month: string; demand: number }>;
  };
};

export type ChatThread = {
  id: string;
  agentId: string;
  title: string;
  createdAt: string; // ISO date-time
  updatedAt: string; // ISO date-time
  messages: ChatMessage[];
  lastRun?: {
    id: string;
    query: string;
    createdAt: string;
    steps: WorkflowStep[];
    report?: AnalysisReport;
  };
};
