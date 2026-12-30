import { NextRequest } from "next/server";
import { graph } from "@/lib/agents/graph";
import { formatSSE } from "@/lib/utils/stream";
import { parseResearchRequest } from "@/lib/validation";
import { guardExpensivePost, hasOversizedBody } from "@/lib/security/http";
import { resolveLiveForRequest, runWithLiveGateAsync } from "@/lib/security/live";

export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(req: NextRequest) {
  const guard = guardExpensivePost(req, "research");
  if (!guard.ok) return jsonError(guard.error, guard.status);
  if (hasOversizedBody(req)) return jsonError("Request body too large", 413);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("JSON object required", 400);
  }

  const parsed = parseResearchRequest(body);
  if (!parsed.ok) return jsonError(parsed.error, parsed.status);

  const { query, maxIterations } = parsed;
  const allowLive = resolveLiveForRequest(req);
  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const sendUpdate = (event: string, payload: Record<string, unknown>) => {
        if (!closed) controller.enqueue(encoder.encode(formatSSE(event, payload)));
      };
      const close = () => {
        if (!closed) {
          closed = true;
          controller.close();
        }
      };

      try {
        await runWithLiveGateAsync(allowLive, async () => {
          sendUpdate("agent_start", {
            message: "Initializing Multi-Agent Veritas-Engine...",
            mode: allowLive ? "live" : "simulated",
          });

          const effectiveQuery =
            allowLive || query.includes("__DEMO__") ? query : `${query} __DEMO__`;

          const graphInput = {
            userQuery: effectiveQuery,
            maxIterations,
            iterations: 0,
            messages: [],
            plan: [],
            queries: [],
            searchResults: [],
            criticScore: 0,
            criticFeedback: "",
            synthesizedOutput: "",
            logs: [],
          };

          const eventStream = await graph.stream(graphInput, { streamMode: "updates" });

          for await (const update of eventStream) {
            const nodeName = Object.keys(update)[0];
            const nodeOutput = (update as Record<string, Record<string, unknown>>)[nodeName];
            const rawResults = nodeOutput.searchResults;
            const sources = Array.isArray(rawResults)
              ? rawResults.flatMap((item) =>
                  Array.isArray((item as { sources?: unknown })?.sources)
                    ? ((item as { sources: unknown[] }).sources)
                    : [],
                )
              : [];
            const simulated = Array.isArray(rawResults)
              ? rawResults.some((item) => (item as { simulated?: boolean })?.simulated === true) || sources.length === 0
              : false;

            sendUpdate("node_complete", {
              node: nodeName,
              output: {
                plan: nodeOutput.plan || [],
                queries: nodeOutput.queries || [],
                criticScore: nodeOutput.criticScore || 0,
                criticFeedback: nodeOutput.criticFeedback || "",
                synthesizedOutput: nodeOutput.synthesizedOutput || "",
                sources,
                simulated,
                logs: nodeOutput.logs || [],
              },
            });
          }

          sendUpdate("agent_end", { message: "Task complete." });
        });
        close();
      } catch (err: unknown) {
        console.error("research stream failed", err instanceof Error ? err.name : "unknown");
        sendUpdate("agent_error", { error: "Research cycle failed. Please try again." });
        close();
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
}
