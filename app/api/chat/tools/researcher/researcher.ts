import { z } from "zod";
import { tool } from "@ai-sdk/provider-utils";
import { getLogger } from "@/app/api/chat/lib/traceLogger";
import { orchestrateResearchExecution, ResearchExecutionResult } from "@/app/api/chat/tools/researchOrchestratorTool/researchOrchestrator";
import { EXA_CATEGORIES } from "@/app/api/chat/tools/researchOrchestratorTool/constants";
import type { ResearchPlan } from "../researchOrchestratorTool/researchStrategy/schema";

interface ResearchResult {
  report: string;
}

const TOOL_NAME = "researcher" as const;

/**
 * Schema for a research objective.
 *
 * Each objective is a complete briefing for the researcher agent.
 * The researcher starts with zero context — include everything relevant.
 */
const objectiveSchema = z.object({
  focusedObjective: z.string().describe(
    "What the researcher needs to understand and investigate. The core question or topic."
  ),

  focusAreas: z.array(z.string()).describe(
    "Specific dimensions, aspects, or questions to explore within this objective."
  ),

  keyEntities: z.array(z.string()).describe(
    "Critical terms, names, or concepts the researcher must know about."
  ),

  categories: z.array(z.string()).optional().describe(
    "Content types to search (e.g., 'research paper', 'news', 'company'). Omit for broad search."
  ),

  timeContext: z.object({
    startDate: z.string().optional().describe("Start date in YYYY-MM-DD format."),
    endDate: z.string().optional().describe("End date in YYYY-MM-DD format."),
    recencyBias: z.enum(["critical", "preferred", "neutral"]).default("neutral").describe(
      "How important recent information is for this research."
    ),
  }).optional().describe(
    "Time bounds for the research. Use when recency matters."
  ),
});

/**
 * Researcher Tool.
 *
 * A specialist research agent that discovers, assesses, extracts, and synthesizes
 * information based on provided objectives. Each objective is a complete briefing.
 *
 * Multiple objectives execute in parallel for efficiency.
 */
export const researcher = tool({
  description:
    "A specialist research agent. Provide focused objectives — the researcher will discover, assess, extract, and synthesize relevant information. Multiple objectives execute in parallel.",
  inputSchema: z.object({
    objectives: z.array(objectiveSchema).min(1).describe(
      "Research objectives to investigate. Each is a complete briefing — include all relevant context."
    ),
  }),
  execute: async ({ objectives }: { objectives: z.infer<typeof objectiveSchema>[] }) => {
    const logger = getLogger();
    logger?.logToolCallStart(TOOL_NAME, { objectiveCount: objectives.length });

    // Emit session starting status
    logger?.emitSessionProgress({
      status: 'starting',
      totalObjectives: objectives.length,
      completedObjectives: 0,
    });

    const currentDate = new Date();
    const formattedDate = currentDate.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    console.log(`\n### Executing ${TOOL_NAME} with ${objectives.length} objective(s) ###`);
    if (objectives.length > 1) {
      console.log(`   -> Objectives will be executed in parallel.`);
    }

    let finalReport = "";
    const failedObjectives: { objective: string; error: string }[] = [];
    let error: unknown = null;
    let completedCount = 0;

    try {
      // Emit initial objective statuses
      objectives.forEach((objective, index) => {
        const objectiveId = `objective-${index}`;
        logger?.emitObjectiveProgress(objectiveId, {
          objective: objective.focusedObjective,
          status: 'pending',
          progress: 0,
          focusAreas: objective.focusAreas,
          keyEntities: objective.keyEntities,
          categories: objective.categories || [],
        });
      });

      const researchPromises = objectives.map((objective, index) => {
        const objectiveId = `objective-${index}`;

        // Map to internal ResearchPlan format
        const researchPlan: ResearchPlan = {
          focusedObjective: objective.focusedObjective,
          focusAreas: objective.focusAreas,
          keyEntities: objective.keyEntities,
          recommendedCategories: (objective.categories as (typeof EXA_CATEGORIES)[number][]) || [],
          timeContext: objective.timeContext
            ? {
                startDate: objective.timeContext.startDate,
                endDate: objective.timeContext.endDate,
                recencyRequired: objective.timeContext.recencyBias === "critical"
                  ? "high"
                  : objective.timeContext.recencyBias === "preferred"
                    ? "medium"
                    : "low",
              }
            : undefined,
        };

        // Console: full objective details
        console.log(`\n  ┌─ [Objective ${index + 1}/${objectives.length}] ─────────────────────────────────────`);
        console.log(`  │ Focused: ${objective.focusedObjective}`);
        console.log(`  │ Focus Areas: ${objective.focusAreas.join(', ')}`);
        console.log(`  │ Key Entities: ${objective.keyEntities.join(', ')}`);
        if (objective.categories?.length) {
          console.log(`  │ Categories: ${objective.categories.join(', ')}`);
        }
        if (objective.timeContext) {
          const start = objective.timeContext.startDate ?? 'any';
          const end = objective.timeContext.endDate ?? 'now';
          console.log(`  │ Time: ${start} → ${end} (recency: ${objective.timeContext.recencyBias})`);
        }
        console.log(`  └──────────────────────────────────────────────────────────────`);

        // TraceLogger: full objective
        logger?.logToolInternalStep(TOOL_NAME, 'OBJECTIVE_RECEIVED', objective);

        // Emit objective starting status
        logger?.emitObjectiveProgress(objectiveId, {
          objective: objective.focusedObjective,
          status: 'active',
          progress: 0.1,
          focusAreas: objective.focusAreas,
          keyEntities: objective.keyEntities,
          categories: objective.categories || [],
        });

        // Update session to active
        logger?.emitSessionProgress({
          status: 'active',
          totalObjectives: objectives.length,
          completedObjectives: completedCount,
        });

        return orchestrateResearchExecution(researchPlan, formattedDate, index, objectiveId);
      });

      const results = await Promise.allSettled(researchPromises);

      console.log(`\n### ${TOOL_NAME} - All objectives completed. Consolidating reports. ###`);

      const reportParts: string[] = [];

      results.forEach((result, index) => {
        const objective = objectives[index].focusedObjective;
        const objectiveId = `objective-${index}`;

        if (result.status === "fulfilled") {
          const value = result.value as ResearchExecutionResult;
          const report = value.finalSynthesisReport.finalDocument;

          reportParts.push(`## Research Report for Objective: "${objective}"\n\n${report}`);

          // Emit objective completion
          completedCount++;
          logger?.emitObjectiveProgress(objectiveId, {
            objective: objective,
            status: 'complete',
            progress: 1,
          });

          console.log(
            `  ✅ Report for objective "${objective.substring(0, 50)}..." is ${report.length} chars.`
          );
          logger?.logToolInternalStep(TOOL_NAME, `CONSOLIDATE_REPORT_${index}`, {
            objective: objective,
            reportLength: report.length,
            status: "success",
          });
        } else {
          const errorMessage =
            result.reason instanceof Error ? result.reason.message : String(result.reason);
          failedObjectives.push({ objective, error: errorMessage });

          // Emit objective failure
          logger?.emitObjectiveProgress(objectiveId, {
            objective: objective,
            status: 'failed',
            progress: 0,
            error: errorMessage,
          });

          console.log(
            `  ❌ Failed objective "${objective.substring(0, 50)}...": ${errorMessage}`
          );
          logger?.logToolInternalStep(TOOL_NAME, `CONSOLIDATE_REPORT_${index}`, {
            objective: objective,
            error: errorMessage,
            status: "failed",
          });
        }

        // Update session progress
        logger?.emitSessionProgress({
          status: 'active',
          totalObjectives: objectives.length,
          completedObjectives: completedCount,
        });
      });

      if (reportParts.length > 0) {
        finalReport = reportParts.join("\n\n---\n\n");
      }

      if (failedObjectives.length > 0) {
        const failedSummary = failedObjectives
          .map(({ objective, error }) => `- **"${objective}"**: ${error}`)
          .join("\n");

        const failedSection = `## Failed Research Objectives\n\nThe following objectives could not be completed:\n\n${failedSummary}`;

        finalReport = finalReport ? `${finalReport}\n\n---\n\n${failedSection}` : failedSection;
      }

      if (reportParts.length === 0 && failedObjectives.length > 0) {
        finalReport = `## Research Execution Summary\n\nAll research objectives failed. Please review the errors above and consider refining your search criteria.\n\n${finalReport}`;
      }

      console.log(
        `[${TOOL_NAME}] Consolidation complete. Successful: ${objectives.length - failedObjectives.length}, Failed: ${failedObjectives.length}`
      );

      // Emit final session status
      logger?.emitSessionProgress({
        status: failedObjectives.length === objectives.length ? 'error' : 'complete',
        totalObjectives: objectives.length,
        completedObjectives: completedCount,
        error: failedObjectives.length > 0 ? `${failedObjectives.length} objectives failed` : undefined,
      });
    } catch (e) {
      error = e;
      console.error(`[${TOOL_NAME}] Unexpected error during execution:`, e);
      finalReport = `## Unexpected Error During Research Execution\n\nAn unexpected error occurred: ${
        e instanceof Error ? e.message : String(e)
      }\n\nThis typically indicates a system issue rather than a problem with your research objectives.`;

      // Emit error session status
      logger?.emitSessionProgress({
        status: 'error',
        totalObjectives: objectives.length,
        completedObjectives: completedCount,
        error: e instanceof Error ? e.message : String(e),
      });

      // Emit error notification
      logger?.emitError(e instanceof Error ? e.message : String(e), {
        phase: 'research-execution',
        retryable: false,
      });
    } finally {
      logger?.logToolCallEnd(
        TOOL_NAME,
        {
          finalReportLength: finalReport.length,
        },
        error
      );
    }

    console.log(`### ${TOOL_NAME} Execution Finished ###\n`);

    const result: ResearchResult = {
      report: finalReport,
    };

    return result;
  },
});
