import { z } from "zod";
import { tool } from "@ai-sdk/provider-utils";
import { getContext } from "@/app/api/chat/lib/traceLogger";

const TOOL_NAME = "researchMemoryTool" as const;

// Thread-scoped in-memory storage. Each conversation thread has isolated memory.
// For durable persistence across server restarts, back this with a datastore.
const researchMemoryByThread = new Map<string, Array<{ timestamp: string; content: string }>>();

export const researchMemoryTool = tool({
  description:
    "Persistent knowledge accumulation throughout the conversation. Builds cumulative understanding and tracks key insights discovered through retrieval and reasoning.",
  inputSchema: z.object({
    note: z
      .string()
      .describe(
        "Your research note - findings, gaps, connections, or progress observations"
      ),
  }),
  execute: async ({ note }: { note: string }) => {
    const context = getContext();
    const logger = context?.logger;
    const threadId = context?.threadId;
    
    logger?.logToolCallStart(TOOL_NAME, { note });

    // Check if threadId is available
    if (!threadId) {
      logger?.logToolCallEnd(TOOL_NAME, { error: "No threadId available" }, null);
      return {
        acknowledged: false as const,
        totalNotes: 0,
        currentMemory: "Error: Thread context not available",
      };
    }

    // Emit tool status for UI feedback
    logger?.emitToolStatus({
      toolName: 'researchMemoryTool',
      action: 'Recording research note...'
    });

    // Get or initialize thread-specific memory
    const researchMemory = researchMemoryByThread.get(threadId) ?? [];

    const timestamp = new Date().toISOString();
    researchMemory.push({ timestamp, content: note });
    researchMemoryByThread.set(threadId, researchMemory);

    console.log(`\n📝 [${TOOL_NAME}] Research note recorded (thread: ${threadId}):`, note);
    console.log(`📚 Total research notes for thread: ${researchMemory.length}\n`);

    const result = {
      acknowledged: true as const,
      totalNotes: researchMemory.length,
      currentMemory: researchMemory
        .map((entry, index) => `[Note ${index + 1}] ${entry.content}`)
        .join("\n"),
    };

    logger?.logToolCallEnd(TOOL_NAME, result, null);
    return result;
  },
});


