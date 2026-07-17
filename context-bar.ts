/**
 * Context Window Bar Extension
 * 
 * Displays a visual bar showing context window usage with color coding:
 * - Blue: System prompt / Skills
 * - Green: User input
 * - Yellow: Assistant output
 * - Magenta: Cached tokens
 * - Cyan: Reasoning/Thinking tokens
 * - Red: Tool results / RAG
 * 
 * Usage: pi -e ./context-bar.ts
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { AssistantMessage, ToolResultMessage, UserMessage } from "@earendil-works/pi-ai";

// Track token usage by category
interface ContextBreakdown {
  system: number;    // Skills, system prompt
  input: number;     // User messages
  output: number;    // Assistant messages
  cached: number;    // Cached tokens from context
  reasoning: number; // Thinking/reasoning tokens
  tools: number;     // Tool results / RAG
  total: number;
}

export default function (pi: ExtensionAPI) {
  let breakdown: ContextBreakdown = { system: 0, input: 0, output: 0, cached: 0, reasoning: 0, tools: 0, total: 0 };
  let barVisible = false;

  // Extract text from message content
  function extractText(content: string | Array<{ type: string; text?: string }>): string {
    if (typeof content === "string") return content;
    return content.filter(c => c.type === "text").map(c => c.text ?? "").join("");
  }

  // Simple token estimation (words * 1.3 roughly)
  function estimateTokens(text: string): number {
    return text ? Math.ceil(text.split(/\s+/).length * 1.3) : 0;
  }

  // Build breakdown from session entries
  function computeBreakdown(ctx: ExtensionContext): void {
    let system = 0, input = 0, output = 0, cached = 0, reasoning = 0, tools = 0;
    let latestUsage: any = null;

    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "message") continue;
      const msg = entry.message;

      if (msg.role === "user") {
        // User messages - estimate tokens
        input += estimateTokens(extractText((msg as UserMessage).content));
      } else if (msg.role === "assistant") {
        const asstMsg = msg as AssistantMessage;
        latestUsage = asstMsg.usage;  // Track the latest usage
      } else if (msg.role === "toolResult") {
        tools += estimateTokens(extractText((msg as ToolResultMessage).content));
      } else if (msg.role === "compactionSummary" || msg.role === "branchSummary") {
        input += estimateTokens(msg.summary ?? "");
      }
    }

    // Use the latest API usage for accurate totals
    if (latestUsage) {
      const usage = latestUsage as any;
      // The API's totalTokens = input + output + cacheRead + reasoning
      // This is the most accurate measure of context window usage
      const apiTotal = usage.totalTokens ?? 0;
      
      // For visualization, use the latest values (not accumulated)
      output = usage.output ?? 0;
      cached = usage.cacheRead ?? 0;
      reasoning = usage.reasoning ?? 0;
      input = usage.input ?? input;  // Use API input if available
      
      breakdown = { system, input, output, cached, reasoning, tools, total: apiTotal };
    } else {
      // Fallback: estimate total
      breakdown = { system, input, output, cached, reasoning, tools, total: input + output + cached + reasoning + tools + system };
    }
  }

  // Create the visual bar
  function renderBar(width: number, ctx: ExtensionContext): string[] {
    computeBreakdown(ctx);

    if (breakdown.total === 0) {
      return ["  No context usage yet"];
    }

    // Get actual context window from model or use conservative default
    const contextWindow = ctx.model?.contextWindow ?? ctx.model?.maxTokens ?? 128000;
    const usagePercent = (breakdown.total / contextWindow) * 100;
    const barWidth = Math.max(10, width - 16);
    const filledWidth = Math.min(barWidth, Math.round((breakdown.total / contextWindow) * barWidth));

    // Build colored segments - sorted by size (largest first)
    const segments = [
      { label: "Sys", value: breakdown.system, color: "\x1b[34m" },     // Blue
      { label: "In", value: breakdown.input, color: "\x1b[32m" },      // Green
      { label: "Out", value: breakdown.output, color: "\x1b[33m" },    // Yellow
      { label: "Cache", value: breakdown.cached, color: "\x1b[35m" },  // Magenta
      { label: "Think", value: breakdown.reasoning, color: "\x1b[36m" }, // Cyan
      { label: "RAG", value: breakdown.tools, color: "\x1b[31m" },     // Red
    ].filter(seg => seg.value > 0)  // Remove empty segments
     .sort((a, b) => b.value - a.value);  // Sort by value descending

    let remaining = filledWidth;
    let bar = "";
    
    // Calculate widths with minimum 1px for non-zero segments
    const segWidths = segments.map(seg => {
      if (seg.value === 0) return 0;
      const width = Math.round((seg.value / breakdown.total) * filledWidth);
      return Math.max(1, width);  // Minimum 1 pixel for non-zero
    });
    
    // Adjust if total exceeds bar width
    const totalSegWidth = segWidths.reduce((a, b) => a + b, 0);
    if (totalSegWidth > filledWidth) {
      // Scale down proportionally
      const scale = filledWidth / totalSegWidth;
      for (let i = 0; i < segWidths.length; i++) {
        if (segWidths[i] > 0) {
          segWidths[i] = Math.max(1, Math.round(segWidths[i] * scale));
        }
      }
    }
    
    for (let i = 0; i < segments.length; i++) {
      if (segWidths[i] > 0) {
        bar += segments[i].color + "█".repeat(segWidths[i]) + "\x1b[0m";
        remaining -= segWidths[i];
      }
    }
    if (remaining > 0) bar += "█".repeat(remaining);
    bar += "░".repeat(barWidth - filledWidth);

    const label = `\x1b[2mCtx:\x1b[0m ${usagePercent.toFixed(1)}%`.padStart(12);
    const legend = segments.map(seg => `${seg.color}●\x1b[0m ${seg.label}`).join(' ');

    return [`${label} [${bar}]${legend}`];
  }

  // Update on session start - always show the bar
  pi.on("session_start", async (_event, ctx) => {
    breakdown = { system: 0, input: 0, output: 0, cached: 0, reasoning: 0, tools: 0, total: 0 };
    // Always show the context bar
    ctx.ui.setWidget("context-bar", renderBar(80, ctx), { placement: "belowEditor" });
    barVisible = true;
  });

  // Update after each turn
  pi.on("turn_end", async (_event, ctx) => {
    if (barVisible) {
      ctx.ui.setWidget("context-bar", renderBar(80, ctx), { placement: "belowEditor" });
    }
  });
}
