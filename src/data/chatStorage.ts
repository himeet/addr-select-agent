import type { ChatThread } from "@/types";
import { loadJson, saveJson } from "@/lib/storage";

const STORAGE_KEY = "agent-platform.chatThreads.v1";

type StorageShape = Record<string, ChatThread[]>;

export function loadAgentThreads(agentId: string): ChatThread[] {
  const all = loadJson<StorageShape>(STORAGE_KEY, {});
  return all[agentId] ?? [];
}

export function saveAgentThreads(agentId: string, threads: ChatThread[]) {
  const all = loadJson<StorageShape>(STORAGE_KEY, {});
  all[agentId] = threads;
  saveJson(STORAGE_KEY, all);
}

