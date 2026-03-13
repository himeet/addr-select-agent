import { Link } from "react-router-dom";
import type { Agent } from "@/types";
import { formatDateTime } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AgentCard({ agent }: { agent: Agent }) {
  const card = (
    <Card
      className={cn(
        "h-full transition focus-visible:ring-2 focus-visible:ring-ring",
        agent.enabled
          ? "hover:-translate-y-0.5 hover:shadow-md"
          : "opacity-55 grayscale",
      )}
    >
      <CardHeader className="pb-4">
        <div className="flex items-start gap-3">
          <Avatar className="h-12 w-12">
            <AvatarFallback
              className={cn(
                "text-base font-bold text-white",
                "bg-gradient-to-br",
                agent.theme.from,
                agent.theme.to,
              )}
            >
              {agent.avatarLabel}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <CardTitle className="truncate">{agent.title}</CardTitle>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{agent.version}</Badge>
              {agent.enabled ? (
                <Badge>可用</Badge>
              ) : (
                <Badge variant="outline">{agent.disabledReason ?? "暂不可用"}</Badge>
              )}
              <Badge variant="outline">创建：{formatDateTime(agent.createdAt)}</Badge>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        <p className="line-clamp-3">{agent.description}</p>
      </CardContent>
    </Card>
  );

  return (
    agent.enabled ? (
      <Link
        to={`/agents/${agent.id}`}
        state={{ from: "home", newThread: true }}
        className="block focus:outline-none"
      >
        {card}
      </Link>
    ) : (
      <div className="block cursor-not-allowed" aria-disabled="true" title={agent.disabledReason ?? "暂不可用"}>
        {card}
      </div>
    )
  );
}
