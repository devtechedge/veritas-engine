"use client";

import React, { memo } from "react";

function inlineParse(text: string, isDarkMode: boolean): React.ReactNode {
  if (!text) return "";
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index} className={`font-bold ${isDarkMode ? "text-white" : "text-slate-900"}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={index}
          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${
            isDarkMode
              ? "bg-slate-950 text-emerald-400 border-slate-800/80"
              : "bg-slate-100 text-slate-700 border-slate-200"
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderMarkdown(md: string, isDarkMode: boolean): React.ReactNode {
  if (!md) return null;

  const parts = md.split(/(```[\s\S]*?```)/g);

  return parts.map((part, i) => {
    if (part.startsWith("```")) {
      const lines = part.split("\n");
      const language = lines[0].replace("```", "").trim();
      const code = lines.slice(1, -1).join("\n");
      return (
        <pre key={i} className={`border p-4 rounded-xl overflow-x-auto text-[11px] font-mono my-4 shadow-inner ${isDarkMode ? "bg-slate-950 border-slate-800/80 text-emerald-400" : "bg-slate-100 border-slate-200 text-slate-800"}`}>
          <div className={`flex justify-between text-[10px] text-slate-500 font-mono mb-2.5 uppercase select-none border-b pb-1.5 ${isDarkMode ? "border-slate-800" : "border-slate-200"}`}>
            <span>{language || "code block"}</span>
            <span>Architecture Snippet</span>
          </div>
          <code>{code}</code>
        </pre>
      );
    }

    const blocks = part.split(/\n{2,}/g);

    return blocks.map((block, j) => {
      const trimmed = block.trim();
      if (!trimmed) return null;

      if (trimmed.startsWith("# ")) {
        return (
          <h1 key={`${i}-${j}`} className={`text-xl font-extrabold mb-4 mt-6 border-b pb-2 tracking-tight ${isDarkMode ? "text-white border-slate-800" : "text-slate-900 border-slate-200"}`}>
            {inlineParse(trimmed.substring(2), isDarkMode)}
          </h1>
        );
      }
      if (trimmed.startsWith("## ")) {
        return (
          <h2 key={`${i}-${j}`} className={`text-sm font-bold mb-3 mt-5 tracking-wider uppercase ${isDarkMode ? "text-emerald-400" : "text-slate-800"}`}>
            {inlineParse(trimmed.substring(3), isDarkMode)}
          </h2>
        );
      }
      if (trimmed.startsWith("### ")) {
        return (
          <h3 key={`${i}-${j}`} className={`text-xs font-semibold mb-2 mt-4 ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>
            {inlineParse(trimmed.substring(4), isDarkMode)}
          </h3>
        );
      }
      if (trimmed.startsWith("> ")) {
        return (
          <blockquote key={`${i}-${j}`} className={`border-l-2 pl-3 mb-4 text-xs ${isDarkMode ? "border-emerald-500/60 text-slate-400" : "border-slate-400 text-slate-600"}`}>
            {inlineParse(trimmed.substring(2), isDarkMode)}
          </blockquote>
        );
      }
      if (trimmed === "---") {
        return <hr key={`${i}-${j}`} className={`my-6 ${isDarkMode ? "border-slate-800" : "border-slate-200"}`} />;
      }
      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        const items = trimmed.split(/\n[\-\*]\s/g).map((item) => item.replace(/^[\-\*]\s/, ""));
        return (
          <ul key={`${i}-${j}`} className="list-disc pl-5 mb-4 space-y-2">
            {items.map((item, idx) => (
              <li key={idx} className={`flex items-start gap-2.5 text-xs leading-relaxed ${isDarkMode ? "text-slate-300" : "text-slate-600"}`}>
                <span className={`mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full ${isDarkMode ? "bg-emerald-500" : "bg-slate-400"}`} />
                <span>{inlineParse(item, isDarkMode)}</span>
              </li>
            ))}
          </ul>
        );
      }
      if (trimmed.startsWith("|") && trimmed.includes("\n|")) {
        const lines = trimmed.split("\n").filter((l) => l.trim().startsWith("|"));
        if (lines.length > 1) {
          const headers = lines[0].split("|").map((h) => h.trim()).filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
          const rows = lines.slice(2).map((row) => row.split("|").map((cell) => cell.trim()).filter((_, idx, arr) => idx > 0 && idx < arr.length - 1));
          return (
            <div key={`${i}-${j}`} className={`overflow-x-auto my-4 rounded-xl border shadow-sm ${isDarkMode ? "border-slate-800/80 bg-slate-950/20" : "border-slate-200 bg-white"}`}>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className={`border-b ${isDarkMode ? "bg-slate-900/60 border-slate-800" : "bg-slate-100 border-slate-200"}`}>
                    {headers.map((h, idx) => (
                      <th key={idx} className={`px-4 py-3 text-[10px] font-bold tracking-wider uppercase ${isDarkMode ? "text-slate-300" : "text-slate-600"}`}>{inlineParse(h, isDarkMode)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode ? "divide-slate-800" : "divide-slate-200"}`}>
                  {rows.map((row, rowIdx) => (
                    <tr key={rowIdx} className={`transition ${isDarkMode ? "hover:bg-slate-800/10" : "hover:bg-slate-100/40"}`}>
                      {row.map((cell, cellIdx) => (
                        <td key={cellIdx} className={`px-4 py-3 font-mono text-[11px] ${isDarkMode ? "text-slate-400" : "text-slate-600"}`}>{inlineParse(cell, isDarkMode)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
      }

      const paragraphLines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);
      return (
        <p key={`${i}-${j}`} className={`mb-4 leading-relaxed text-xs ${isDarkMode ? "text-slate-300" : "text-slate-600"}`}>
          {paragraphLines.map((line, idx) => (
            <React.Fragment key={idx}>
              {inlineParse(line, isDarkMode)}
              {idx < paragraphLines.length - 1 && " "}
            </React.Fragment>
          ))}
        </p>
      );
    });
  });
}

const Markdown = memo(function Markdown({ content, isDark }: { content: string; isDark: boolean }) {
  return <>{renderMarkdown(content, isDark)}</>;
});

export default Markdown;
