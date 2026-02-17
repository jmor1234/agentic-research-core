// app/api/chat/tools/thinkTool/think-tool.ts

import { z } from "zod";
import { tool } from "ai";
import { getLogger } from "@/app/api/chat/lib/traceLogger";

const TOOL_NAME = "thinkTool" as const;

export const thinkTool = tool({
  description:
    "Private reasoning space for analysis, planning, and first principles thinking.",
  inputSchema: z.object({
    thought: z
      .string()
      .describe("Your reasoning — analysis, gaps, connections, or planning."),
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


