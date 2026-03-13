import { useMemo, useState } from "react";
import AgentCard from "@/components/AgentCard";
import { AGENTS } from "@/data/agents";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function HomePage() {
  const [query, setQuery] = useState("");

  const agents = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return AGENTS;

    const q = trimmed.toLowerCase();
    return AGENTS.filter((agent) => {
      const haystack = `${agent.title} ${agent.description} ${agent.version}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [query]);

  return (
    <div className="min-h-screen">
      <header className="border-b bg-background/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <div>
            <div className="text-lg font-semibold tracking-tight">智能体平台</div>
            <div className="text-sm text-muted-foreground">
              选择一个智能体进入对话，查看执行流程与分析报告。
            </div>
          </div>
          <div className="w-[320px] max-w-full">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索智能体（名称 / 简介 / 版本）…"
              aria-label="搜索智能体"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">开放范围</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-sm text-muted-foreground">
            当前仅开放 <span className="font-medium text-foreground">选址与规划智能体</span>
            （包含业务流程与报告导出）。其他智能体以置灰状态展示，暂不可用。
          </CardContent>
        </Card>

        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground">
            共 <span className="font-semibold text-foreground">{agents.length}</span>{" "}
            个智能体
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      </main>
    </div>
  );
}
