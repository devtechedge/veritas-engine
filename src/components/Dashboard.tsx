"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Play, RotateCw, Square, Terminal, CheckCircle2, FileText,
  Sliders, ShieldAlert, BookOpen, ExternalLink, Activity,
} from "lucide-react";
import Markdown from "@/components/Markdown";
import { useTheme } from "@/lib/theme";
import type { SourceItem } from "@/lib/agents/state";

const GRAPH_NODE_IDS: Record<string, string> = {
  planner: "plannerNode",
  search: "searchNode",
  critic: "criticNode",
  synthesizer: "synthesizerNode",
};

interface LogEntry {
  node: string;
  message: string;
  timestamp: string;
}

interface NodeOutput {
  logs?: string[];
  criticScore?: number;
  criticFeedback?: string;
  synthesizedOutput?: string;
  sources?: SourceItem[];
  simulated?: boolean;
  queries?: string[];
}

const INQUIRY_SAMPLES = [
  "Next.js Edge Execution Performance Limits",
  "LangGraph vs CrewAI for production multi-agent orchestration",
  "Trade-offs of serverless GPUs for LLM inference at scale",
  "Evaluating Gemini 2.5 Flash for agentic research pipelines",
  "Comparing RAG architectures for enterprise chatbots in 2026",
] as const;

interface DashboardProps {
  version: string;
}

export default function Dashboard({ version }: DashboardProps) {
  const { isDark: isDarkMode, toggleTheme } = useTheme();
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [query, setQuery] = useState("");
  const [maxIterations, setMaxIterations] = useState(2);
  const [loading, setLoading] = useState(false);
  const [activeNode, setActiveNode] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [document, setDocument] = useState("");
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [simulatedQueries, setSimulatedQueries] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [executionSteps, setExecutionSteps] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<"brief" | "critic" | "sources">("brief");
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [logs]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const addLog = (node: string, msg: string) => {
    const timestamp = new Date().toLocaleTimeString([], { hour12: false });
    setLogs((prev) => [...prev, { node, message: msg, timestamp }]);
  };

  const triggerSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || loading) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setActiveNode("plannerNode");
    setLogs([]);
    setScore(null);
    setFeedback("");
    setDocument("");
    setSources([]);
    setSimulatedQueries([]);
    setCopied(false);
    setExecutionSteps([]);
    setActiveTab("brief");

    addLog("system", `Initializing Agentic Verification protocol for: "${query.trim()}"`);

    // Tunnel the __DEMO__ suffix to the backend when Demo Mode is active.
    const finalQuery = isDemoMode ? `${query.trim()} __DEMO__` : query.trim();

    try {
      const response = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: finalQuery, maxIterations }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        let detail = `HTTP ${response.status}`;
        try {
          const errBody = (await response.json()) as { error?: string };
          if (errBody.error) detail = errBody.error;
        } catch {
          /* non-JSON error body */
        }
        addLog("error", `Request rejected: ${detail}`);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;

          const eventMatch = line.match(/^event:\s*(.*)$/m);
          const dataMatch = line.match(/^data:\s*(.*)$/m);
          if (!eventMatch || !dataMatch) continue;

          let payload: { node?: string; output?: NodeOutput; error?: string };
          try {
            payload = JSON.parse(dataMatch[1].trim());
          } catch {
            addLog("error", "Malformed stream frame ignored.");
            continue;
          }
          const eventType = eventMatch[1].trim();

          if (eventType === "node_complete") {
            const node = GRAPH_NODE_IDS[payload.node ?? ""] || payload.node || "unknown";
            const output = payload.output ?? {};
            setActiveNode(node);
            setExecutionSteps((prev) => [...prev, node]);

            if (output.logs) output.logs.forEach((msg: string) => addLog(node, msg));
            if (output.criticScore !== undefined && output.criticScore > 0) setScore(output.criticScore);
            if (output.criticFeedback) setFeedback(output.criticFeedback);
            if (output.synthesizedOutput) setDocument(output.synthesizedOutput);
            if (Array.isArray(output.sources) && output.sources.length) {
              setSources((prev) => [...prev, ...output.sources!]);
            }
            if (output.simulated && Array.isArray(output.queries)) {
              setSimulatedQueries((prev) => [...prev, ...output.queries!]);
            } else if (output.simulated) {
              setSimulatedQueries((prev) => (prev.length ? prev : [query.trim()]));
            }
          } else if (eventType === "agent_error") {
            addLog("error", payload.error || "Execution failed.");
          } else if (eventType === "agent_end") {
            addLog("system", "Engine cycle complete.");
            setActiveNode(null);
          }
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        addLog("system", "Cycle stopped.");
      } else {
        addLog("error", "Cycle failed. Please try again.");
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
      setActiveNode(null);
    }
  };

  const copyBriefToClipboard = async () => {
    if (!document) return;
    try {
      await navigator.clipboard.writeText(document);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addLog("error", "Clipboard unavailable.");
    }
  };

  const exportAsMarkdown = () => {
    if (!document) return;
    const blob = new Blob([document], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `veritas_report_${query.replace(/[^a-z0-9]+/gi, "_").toLowerCase() || "brief"}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const getLogStyle = (node: string, msg: string, dark: boolean) => {
    const lowerMsg = msg.toLowerCase();
    if (node === "system") return "text-slate-500 font-medium";
    if (node === "error" || lowerMsg.includes("failed") || lowerMsg.includes("exception")) {
      return dark ? "text-rose-400 font-semibold" : "text-rose-600 font-semibold";
    }
    if (
      lowerMsg.startsWith("planner") ||
      lowerMsg.startsWith("searcher") ||
      lowerMsg.startsWith("critic") ||
      lowerMsg.startsWith("synthesizer") ||
      ["planner", "search", "searcher", "critic", "synthesizer"].includes(node)
    ) {
      return dark ? "text-emerald-400 font-medium" : "text-slate-700 font-medium";
    }
    return dark ? "text-slate-300" : "text-slate-700";
  };

  const getNodeClasses = (nodeId: string) => {
    const isActive = activeNode === nodeId;
    const isCompleted = executionSteps.includes(nodeId);

    if (isActive) {
      return isDarkMode
        ? "border-emerald-500 bg-emerald-950/10 shadow-[0_0_15px_rgba(16,185,129,0.15)] animate-pulse text-white"
        : "border-slate-400 bg-slate-100 text-slate-800 shadow-sm animate-pulse";
    }
    if (isCompleted) {
      return isDarkMode
        ? "border-emerald-500/80 bg-slate-900/40 text-emerald-400 animate-fade-in"
        : "border-slate-300 bg-slate-50 text-slate-700 animate-fade-in";
    }
    return isDarkMode
      ? "border-slate-800/85 bg-slate-950/40 text-slate-500 select-none"
      : "border-slate-200 bg-white text-slate-500 select-none";
  };

  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = score !== null ? circumference - (circumference * score) / 10 : circumference;

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-all duration-300 ${isDarkMode ? "dark bg-slate-950 text-slate-100 selection:bg-emerald-500/20 selection:text-emerald-400" : "bg-[#f8fafc] text-slate-800 selection:bg-slate-300/40 selection:text-slate-900"}`}>

      <header className={`border-b px-4 sm:px-8 py-4 flex items-center justify-between sticky top-0 z-50 transition-colors duration-300 backdrop-blur-md ${isDarkMode ? "border-slate-900/60 bg-slate-950/80" : "border-slate-200/80 bg-white/90 shadow-sm"}`}>
        <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
          <div className={`h-9 w-9 shrink-0 rounded-lg flex items-center justify-center border ${isDarkMode ? "bg-emerald-500/10 border-emerald-500/30" : "bg-slate-100 border-slate-200"}`}>
            <Activity className={`h-5 w-5 ${isDarkMode ? "text-emerald-500" : "text-slate-700"}`} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className={`text-md font-semibold tracking-wider font-mono ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                VERITAS ENGINE
              </span>
              <span className={`text-[10px] font-bold tracking-widest px-2 py-0.5 rounded border uppercase select-none ${isDarkMode ? "text-emerald-400 border-emerald-500/20 bg-emerald-500/5" : "text-slate-600 border-slate-200 bg-slate-100"}`}>
                v{version}
              </span>
            </div>
            <p className="text-2xs text-slate-500 font-mono truncate">Self-Correcting Autonomous Architecture</p>
          </div>
        </div>

        <div className="flex items-center space-x-3 text-xs select-none shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            data-testid="theme-toggle"
            className={`p-1.5 rounded-lg border transition-all duration-300 flex items-center justify-center ${isDarkMode ? "bg-slate-900 border-slate-800 text-slate-400 hover:text-white" : "bg-white border-slate-200 text-slate-500 hover:text-slate-900 shadow-sm"}`}
            aria-label="Toggle theme"
          >
            {isDarkMode ? (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
            )}
          </button>
          <span className={`hidden sm:inline-flex items-center px-2.5 py-1 rounded-md text-slate-400 border gap-1.5 ${isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200 shadow-sm"}`}>
            <span className={`h-1.5 w-1.5 rounded-full animate-pulse ${isDarkMode ? "bg-emerald-400" : "bg-slate-400"}`} />
            Vercel Serverless Runtime
          </span>
        </div>
      </header>

      <main className="grid grid-cols-1 xl:grid-cols-12 gap-6 p-4 sm:p-6 xl:p-8 pb-8 max-w-[1600px] mx-auto w-full items-stretch">

        <section className="xl:col-span-5 flex flex-col space-y-6 h-full">

          <div className={`border shadow-2xl rounded-xl p-5 space-y-4 transition-all duration-300 ${isDarkMode ? "bg-slate-900/50 border-slate-800/80" : "bg-white border-slate-200/80 shadow-slate-100/40"}`} data-testid="orchestration-panel">
            <h2 className={`text-xs font-bold tracking-widest uppercase flex items-center gap-2 font-mono ${isDarkMode ? "text-slate-400" : "text-slate-500"}`}>
              <Sliders className={`h-4 w-4 ${isDarkMode ? "text-emerald-500" : "text-slate-500"}`} /> Orchestration Panel
            </h2>
            <form onSubmit={triggerSearch} className="space-y-4">
              <div className="space-y-2">
                <label className="text-2xs text-slate-500 font-mono">Inquiry Target</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="e.g., Next.js Edge Execution Performance Limits"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    disabled={loading}
                    data-testid="inquiry-input"
                    className={`w-full rounded-lg px-4 py-3 text-xs outline-none transition duration-200 font-mono ${isDarkMode ? "bg-slate-950/80 border border-slate-800/80 text-slate-200 placeholder-slate-600 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40" : "bg-white border border-slate-200 text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400/30"}`}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {INQUIRY_SAMPLES.map((sample, index) => {
                    const selected = query === sample;
                    const truncated = sample.length > 42 ? `${sample.slice(0, 42)}...` : sample;
                    return (
                      <button
                        key={sample}
                        type="button"
                        title={sample}
                        disabled={loading}
                        onClick={() => setQuery(sample)}
                        data-testid={`inquiry-sample-${index}`}
                        className={`max-w-full truncate px-2 py-1 rounded-md border text-[10px] font-mono transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                          selected
                            ? isDarkMode
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                              : "border-slate-400 bg-slate-100 text-slate-800"
                            : isDarkMode
                              ? "border-slate-800/80 bg-slate-950/60 text-slate-400 hover:border-emerald-500/30 hover:text-emerald-400"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-800 shadow-sm"
                        }`}
                      >
                        {truncated}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 select-none">
                <div className="flex justify-between text-2xs font-mono text-slate-500">
                  <span>Self-Correction Iteration Depth</span>
                  <span className={`font-mono px-1.5 py-0.5 rounded border ${isDarkMode ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" : "text-slate-600 bg-slate-100 border-slate-200"}`}>
                    {maxIterations} Iterations
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="4"
                  value={maxIterations}
                  onChange={(e) => setMaxIterations(Number(e.target.value))}
                  disabled={loading}
                  className={`w-full cursor-pointer h-1.5 rounded-lg appearance-none ${isDarkMode ? "accent-emerald-500" : "accent-slate-600"}`}
                  style={{
                    background: isDarkMode
                      ? `linear-gradient(to right, #10b981 0%, #10b981 ${((maxIterations - 1) / 3) * 100}%, #0f172a ${((maxIterations - 1) / 3) * 100}%, #0f172a 100%)`
                      : `linear-gradient(to right, #475569 0%, #475569 ${((maxIterations - 1) / 3) * 100}%, #e2e8f0 ${((maxIterations - 1) / 3) * 100}%, #e2e8f0 100%)`,
                  }}
                />
              </div>

              <div className={`flex items-center justify-between text-2xs font-mono select-none border-t pt-4 ${isDarkMode ? "border-slate-800/80" : "border-slate-100"}`}>
                <span className="text-slate-500">Execution Mode</span>
                <div className={`relative flex p-0.5 border rounded-lg ${isDarkMode ? "bg-slate-950 border-slate-800/60" : "bg-slate-50 border-slate-200"}`}>
                  <button
                    type="button"
                    onClick={() => setIsDemoMode(true)}
                    data-testid="demo-mode"
                    className={`py-1 px-2.5 text-3xs font-semibold font-mono rounded transition-all duration-300 ${
                      isDemoMode
                        ? isDarkMode ? "bg-slate-900 text-white shadow-sm" : "bg-white text-slate-900 shadow-sm border border-slate-200"
                        : "text-slate-500 hover:text-slate-400"
                    }`}
                  >
                    Demo
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDemoMode(false)}
                    data-testid="live-mode"
                    className={`py-1 px-2.5 text-3xs font-semibold font-mono rounded transition-all duration-300 ${
                      !isDemoMode
                        ? isDarkMode ? "bg-slate-900 text-white shadow-sm" : "bg-white text-slate-900 shadow-sm border border-slate-200"
                        : "text-slate-500 hover:text-slate-400"
                    }`}
                  >
                    Live
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  data-testid="initiate-research"
                  className={`flex-1 text-xs font-mono font-bold py-2.5 px-4 rounded-lg flex items-center justify-center space-x-2 shadow-lg transition duration-200 cursor-pointer ${isDarkMode ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:bg-slate-900 disabled:text-slate-600 disabled:cursor-not-allowed" : "bg-slate-800 hover:bg-slate-700 text-white disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed border border-slate-700"}`}
                >
                  {loading ? (
                    <>
                      <RotateCw className={`h-4 w-4 animate-spin ${isDarkMode ? "text-slate-950" : "text-white"}`} />
                      <span>Resolving Agent Cycle {executionSteps.length + 1}...</span>
                    </>
                  ) : (
                    <>
                      <Play className={`h-4 w-4 stroke-none ${isDarkMode ? "fill-slate-950" : "fill-white"}`} />
                      <span>Initiate Research Cycle</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  disabled={!loading}
                  data-testid="stop-research"
                  aria-label="Stop research cycle"
                  className={`py-2.5 px-3 rounded-lg border text-xs font-mono transition disabled:opacity-40 ${isDarkMode ? "border-slate-800 text-slate-300 hover:border-rose-500/60 hover:text-rose-400" : "border-slate-200 text-slate-600 hover:border-rose-400 hover:text-rose-600"}`}
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </div>

          <div className={`border shadow-2xl rounded-xl p-5 flex flex-col flex-1 transition-all duration-300 ${isDarkMode ? "bg-slate-900/50 border-slate-800/80" : "bg-white border-slate-200/80 shadow-slate-100/40"}`} data-testid="graph-visualizer">
            <div>
              <h2 className={`text-xs font-bold tracking-widest uppercase flex items-center gap-2 mb-6 font-mono ${isDarkMode ? "text-slate-400" : "text-slate-500"}`}>
                <Activity className={`h-4 w-4 ${isDarkMode ? "text-emerald-500" : "text-slate-500"}`} /> Graph Visualizer
              </h2>

              <div className="space-y-4 relative select-none">
                <div className={`absolute left-[29px] top-6 bottom-6 w-0.5 border-l border-dashed z-0 ${isDarkMode ? "border-slate-800" : "border-slate-200"}`} />
                {[
                  { id: "plannerNode", label: "Planner Agent", desc: "Formulates objective blueprints" },
                  { id: "searchNode", label: "Retrieval Cluster", desc: "Concurrent multi-query search protocols" },
                  { id: "criticNode", label: "Critic Quality Auditor", desc: "Automated verification & feedback loops" },
                  { id: "synthesizerNode", label: "Synthesis Engine", desc: "Compiles briefs into structured Markdown" },
                ].map((step, idx) => {
                  const isActive = activeNode === step.id;
                  const isCompleted = executionSteps.includes(step.id);

                  return (
                    <div key={step.id} className="relative z-10">
                      <div className={`flex items-center space-x-4 p-3 rounded-lg border transition duration-200 ${getNodeClasses(step.id)}`}>
                        <div
                          className={`h-8 w-8 rounded-full border flex items-center justify-center text-xs font-mono font-bold shrink-0 transition duration-200 ${
                            isActive
                              ? isDarkMode
                                ? "bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.15)]"
                                : "bg-slate-100 border-slate-400 text-slate-700 shadow-sm"
                              : isCompleted
                              ? isDarkMode
                                ? "bg-slate-900 border-slate-800 text-slate-400 animate-fade-in"
                                : "bg-slate-100 border-slate-300 text-slate-600 animate-fade-in"
                              : isDarkMode ? "bg-slate-950 border-slate-900 text-slate-600" : "bg-white border-slate-200 text-slate-400"
                          }`}
                        >
                          {isActive ? (
                            <RotateCw className={`h-4 w-4 animate-spin ${isDarkMode ? "text-emerald-500" : "text-slate-600"}`} />
                          ) : isCompleted ? (
                            <CheckCircle2 className={`h-4 w-4 animate-fade-in ${isDarkMode ? "text-emerald-500" : "text-slate-600"}`} />
                          ) : (
                            <span className="text-2xs">0{idx + 1}</span>
                          )}
                        </div>
                        <div>
                          <p className={`text-xs font-bold tracking-wide font-mono ${isDarkMode ? "text-slate-100" : "text-slate-900"}`}>
                            {step.label}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 font-mono">{step.desc}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {score !== null && (
              <div className={`mt-6 border p-3 flex items-center justify-between font-mono select-none rounded-xl ${isDarkMode ? "border-slate-800/85 bg-slate-950/60" : "border-slate-200 bg-slate-50/50"}`}>
                <span className="text-2xs text-slate-500">Critic Score Outcome:</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded border ${
                    score >= 8
                      ? isDarkMode
                        ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/30"
                        : "bg-slate-100 text-slate-800 border-slate-300"
                      : isDarkMode
                        ? "bg-amber-950/40 text-amber-400 border-amber-800/30"
                        : "bg-slate-100 text-slate-800 border-slate-300"
                  }`}
                >
                  {score} / 10
                </span>
              </div>
            )}
          </div>
        </section>

        <section className="xl:col-span-7 flex flex-col space-y-6 h-full">

          <div className={`border shadow-2xl rounded-xl p-4 h-64 flex flex-col font-mono text-[11px] transition-all duration-300 ${isDarkMode ? "bg-slate-950 border-slate-800/50" : "bg-[#f1f5f9] border-slate-200/80"}`} data-testid="logstream">
            <div className={`flex items-center justify-between border-b pb-3 mb-4 select-none ${isDarkMode ? "border-slate-900/60" : "border-slate-200"}`}>
              <span className={`flex items-center gap-2 font-bold tracking-wider ${isDarkMode ? "text-slate-400" : "text-slate-600"}`}>
                <Terminal className={`h-4 w-4 ${isDarkMode ? "text-emerald-500" : "text-slate-500"}`} /> LIVE LOGSTREAM TELEMETRY
              </span>
              <div className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full animate-pulse ${isDarkMode ? "bg-emerald-400" : "bg-slate-400"}`} />
                <span className="text-[9px] font-bold text-slate-500">SYS: READY</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-2 custom-scrollbar">
              {logs.length === 0 ? (
                <div className="text-slate-500 h-full flex items-center justify-center select-none italic">
                  Systems idle. Enter query and submit to trace routing events.
                </div>
              ) : (
                logs.map((log, index) => {
                  const logStyle = getLogStyle(log.node, log.message, isDarkMode);
                  const lowerMsg = log.message.toLowerCase();
                  const isErrorLog =
                    log.node === "error" ||
                    lowerMsg.includes("failed") ||
                    lowerMsg.includes("exception");
                  const isSystemLog = log.node === "system";
                  return (
                    <div key={index} className={`flex items-start space-x-2 leading-relaxed border-b last:border-0 pb-1 last:pb-0 ${isDarkMode ? "border-slate-900/40" : "border-slate-200/40"}`}>
                      <span className={`shrink-0 select-none ${isDarkMode ? "text-slate-600" : "text-slate-400"}`}>[{log.timestamp}]</span>
                      <span className={`font-semibold uppercase shrink-0 tracking-wide ${logStyle}`}>
                        {log.node}:
                      </span>
                      <span className={`break-words ${isErrorLog || isSystemLog ? logStyle : isDarkMode ? "text-slate-300" : "text-slate-600"}`}>{log.message}</span>
                    </div>
                  );
                })
              )}
              <div ref={terminalEndRef} />
            </div>
          </div>

          <div className={`border flex flex-col overflow-hidden flex-1 min-h-[420px] h-full shadow-2xl rounded-xl transition-all duration-300 ${isDarkMode ? "bg-slate-900/30 border-slate-800/80 backdrop-blur-sm" : "bg-white border-slate-200/80"}`} data-testid="brief-panel">

            <div className={`flex p-1 border rounded-lg max-w-sm mt-4 ml-4 select-none ${isDarkMode ? "bg-slate-950 border-slate-800/60" : "bg-slate-50 border-slate-200"}`}>
              <button
                type="button"
                onClick={() => setActiveTab("brief")}
                data-testid="tab-brief"
                className={`flex-1 py-1.5 px-3 text-xs font-semibold font-mono text-center transition-all duration-300 rounded-md flex items-center justify-center gap-1.5 ${
                  activeTab === "brief"
                    ? isDarkMode ? "bg-slate-900 border border-slate-800 text-white shadow-md" : "bg-white border border-slate-200 text-slate-900 shadow-sm animate-fade-in"
                    : "text-slate-500 hover:text-slate-400"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Synthesized Brief
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("critic")}
                data-testid="tab-critic"
                className={`flex-1 py-1.5 px-3 text-xs font-semibold font-mono text-center transition-all duration-300 rounded-md flex items-center justify-center gap-1.5 ${
                  activeTab === "critic"
                    ? isDarkMode ? "bg-slate-900 border border-slate-800 text-white shadow-md" : "bg-white border border-slate-200 text-slate-900 shadow-sm animate-fade-in"
                    : "text-slate-500 hover:text-slate-400"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Quality Audit
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("sources")}
                data-testid="tab-sources"
                className={`flex-1 py-1.5 px-3 text-xs font-semibold font-mono text-center transition-all duration-300 rounded-md flex items-center justify-center gap-1.5 ${
                  activeTab === "sources"
                    ? isDarkMode ? "bg-slate-900 border border-slate-800 text-white shadow-md" : "bg-white border border-slate-200 text-slate-900 shadow-sm animate-fade-in"
                    : "text-slate-500 hover:text-slate-400"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Source Matrix
              </button>
            </div>

            <div className="flex-1 min-h-0 p-6 overflow-y-auto">
              {activeTab === "brief" && (
                document ? (
                  <div className="flex-1 flex flex-col gap-4">
                    <div className={`flex items-center justify-between border-b pb-3 select-none ${isDarkMode ? "border-slate-900/60" : "border-slate-100"}`}>
                      <div className="flex items-center gap-2">
                        <BookOpen className={`h-4 w-4 ${isDarkMode ? "text-emerald-500" : "text-slate-500"}`} />
                        <span className="text-2xs font-mono text-slate-400 uppercase tracking-wider">Research brief</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono">
                        <button
                          type="button"
                          onClick={copyBriefToClipboard}
                          data-testid="copy-brief"
                          className={`px-2.5 py-1 text-3xs rounded flex items-center gap-1.5 transition-all border ${isDarkMode ? "border-slate-800 bg-slate-950 hover:bg-slate-900 text-slate-300 hover:text-white" : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 shadow-sm"}`}
                        >
                          <FileText className="h-3 w-3" />
                          <span>{copied ? "Copied" : "Copy Brief"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={exportAsMarkdown}
                          className={`px-2.5 py-1 text-3xs rounded flex items-center gap-1.5 transition-all border ${isDarkMode ? "border-emerald-800/40 bg-emerald-950/10 hover:bg-emerald-950/30 text-emerald-400 hover:text-emerald-300" : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 shadow-sm"}`}
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Export .md</span>
                        </button>
                      </div>
                    </div>
                    <div className={`markdown-body space-y-4 leading-relaxed custom-scrollbar ${isDarkMode ? "text-slate-300" : "text-slate-600"}`} data-testid="synthesized-brief">
                      <Markdown content={document} isDark={isDarkMode} />
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500 h-64 flex flex-col items-center justify-center space-y-3 select-none">
                    <FileText className={`h-10 w-10 ${isDarkMode ? "text-slate-700" : "text-slate-300"}`} />
                    <p className="text-xs font-medium">No briefs generated yet. Complete an execution pass to construct output.</p>
                  </div>
                )
              )}

              {activeTab === "critic" && (
                score !== null ? (
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-6">
                    <div className={`md:col-span-4 flex flex-col items-center justify-center border rounded-xl p-4 select-none ${isDarkMode ? "border-slate-800/60 bg-slate-950/30" : "border-slate-200 bg-white"}`}>
                      <div className="relative flex items-center justify-center">
                        <svg className="h-24 w-24 transform -rotate-90">
                          <circle
                            cx="48"
                            cy="48"
                            r={radius}
                            className={`fill-none ${isDarkMode ? "stroke-slate-900" : "stroke-slate-200"}`}
                            strokeWidth="6"
                          />
                          <circle
                            cx="48"
                            cy="48"
                            r={radius}
                            className={`fill-none transition-all duration-1000 ease-out ${isDarkMode ? "stroke-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.2)]" : "stroke-slate-500"}`}
                            strokeWidth="6"
                            strokeDasharray={circumference}
                            strokeDashoffset={strokeDashoffset}
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className={`absolute font-mono text-lg font-bold ${isDarkMode ? "text-white" : "text-slate-900"}`} data-testid="quality-score">{score}<span className="text-slate-500 text-xs">/10</span></span>
                      </div>
                      <div className="text-center mt-3 font-mono">
                        <h4 className={`text-2xs font-semibold uppercase tracking-wider ${isDarkMode ? "text-slate-300" : "text-slate-600"}`}>Quality Audit Score</h4>
                        <p className="text-3xs mt-0.5 text-slate-500">Automated validation criteria</p>
                      </div>
                    </div>

                    <div className="md:col-span-8 flex flex-col gap-3">
                      <div className={`flex items-center gap-2 border-b pb-2 select-none ${isDarkMode ? "border-slate-900/60" : "border-slate-200"}`}>
                        <ShieldAlert className={`h-4 w-4 ${isDarkMode ? "text-emerald-500" : "text-slate-500"}`} />
                        <span className={`text-2xs font-mono uppercase tracking-wider ${isDarkMode ? "text-slate-400" : "text-slate-500"}`}>Auditor Notes & Gap Rectifications</span>
                      </div>
                      <div className={`flex-1 text-xs leading-relaxed font-mono max-h-[300px] overflow-y-auto pr-2 custom-scrollbar p-3 rounded-lg border ${isDarkMode ? "text-slate-300 bg-slate-950/20 border-slate-900" : "text-slate-600 bg-slate-50/50 border-slate-200"}`}>
                        {feedback || "Evaluator has not left notes on current payload."}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500 h-64 flex flex-col items-center justify-center space-y-3 select-none">
                    <ShieldAlert className={`h-10 w-10 ${isDarkMode ? "text-slate-700" : "text-slate-300"}`} />
                    <p className="text-xs font-medium">Audits trigger dynamically during execution phases.</p>
                  </div>
                )
              )}

              {activeTab === "sources" && (
                sources.length || simulatedQueries.length ? (
                  <div className="flex-1 flex flex-col gap-4" data-testid="source-matrix">
                    <div className={`flex items-center justify-between gap-2 border-b pb-2 select-none ${isDarkMode ? "border-slate-900/60" : "border-slate-200"}`}>
                      <span className={`flex items-center gap-2 text-2xs font-mono uppercase tracking-wider ${isDarkMode ? "text-slate-400" : "text-slate-500"}`}>
                        <BookOpen className={`h-4 w-4 ${isDarkMode ? "text-emerald-500" : "text-slate-500"}`} />
                        {sources.length ? "Retrieved sources" : "Simulated queries"}
                      </span>
                      <span className={`text-[9px] font-bold px-2 py-1 rounded uppercase tracking-wider border ${isDarkMode ? "bg-slate-900 border-slate-800 text-amber-400" : "bg-white border-slate-200 text-amber-700"}`}>
                        {sources.length ? "Live retrieval" : "No external sources"}
                      </span>
                    </div>
                    <div className="space-y-3 max-h-[350px] overflow-y-auto pr-2 custom-scrollbar font-mono">
                      {sources.length
                        ? sources.map((src, idx) => (
                            <a
                              key={`${src.url}-${idx}`}
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className={`p-4 rounded-xl border flex justify-between items-center text-xs transition-colors ${isDarkMode ? "bg-slate-950/40 border-slate-800 hover:border-slate-700" : "bg-slate-50/50 border-slate-200 hover:border-slate-300"}`}
                            >
                              <div className="space-y-1 min-w-0">
                                <p className={`font-semibold flex items-center gap-1.5 truncate ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>
                                  {src.title} <ExternalLink className="h-3 w-3 shrink-0 text-slate-500" />
                                </p>
                                <p className="text-[10px] text-slate-500 truncate">{new URL(src.url).host}</p>
                              </div>
                            </a>
                          ))
                        : Array.from(new Set(simulatedQueries)).map((q, idx) => (
                            <div key={`${q}-${idx}`} className={`p-4 rounded-xl border text-xs ${isDarkMode ? "bg-slate-950/40 border-slate-800" : "bg-slate-50/50 border-slate-200"}`}>
                              <p className={isDarkMode ? "text-slate-300" : "text-slate-700"}>{q}</p>
                              <p className="text-[10px] text-slate-500 mt-1">Planned query - no external retrieval in Demo mode.</p>
                            </div>
                          ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500 h-64 flex flex-col items-center justify-center space-y-3 select-none">
                    <BookOpen className={`h-10 w-10 ${isDarkMode ? "text-slate-700" : "text-slate-300"}`} />
                    <p className="text-xs font-medium">Source indexing appears after a run.</p>
                  </div>
                )
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
