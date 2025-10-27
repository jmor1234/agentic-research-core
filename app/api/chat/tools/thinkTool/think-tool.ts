import { z } from "zod";
import { tool } from "@ai-sdk/provider-utils";
import { getLogger } from "@/app/api/chat/lib/traceLogger";

const TOOL_NAME = "thinkTool" as const;

export const thinkTool = tool({
  description:
    "Your reasoning space for analyzing findings, planning research strategy, and tracking key insights. Use this to process tool results, evaluate what you've learned, identify gaps, and plan next steps. Really just use it as your general purpose reasoning and thinking notepad, this is your own private notepad for your own thoughts and ideas. Use this to think and reason and plan from first principles.",
  inputSchema: z.object({
    thought: z
      .string()
      .describe(
        "Your structured reasoning - analysis of findings, gaps identified, connections discovered, or strategic planning for next steps."
      ),
  }),
  execute: async ({ thought }: { thought: string }) => {
    const logger = getLogger();
    logger?.logToolCallStart(TOOL_NAME, { thought });

    // Emit tool status for UI feedback
    logger?.emitToolStatus({
      toolName: 'thinkTool',
      action: 'Thinking about research strategy...'
    });

    console.log(`\n🤔 [${TOOL_NAME}] Reasoning: ${thought}\n`);

    const result = { acknowledged: true } as const;
    logger?.logToolCallEnd(TOOL_NAME, result, null);
    return result;
  },
});


