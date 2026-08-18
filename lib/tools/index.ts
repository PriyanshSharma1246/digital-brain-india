import { registerTools } from "./registry";
import { calculatorTool } from "./calculator";
import { dateTimeTool } from "./dateTime";
import { liveSearchTool } from "./liveSearch";
import { agricultureTool } from "./agriculture";
import { healthcareTool } from "./healthcare";
import { educationTool } from "./education";
import { transportTool } from "./transport";
import { energyTool } from "./energy";

export type { Tool, ToolResult, ToolMetadata, ToolFailure } from "./types";
export {
  registerTool,
  registerTools,
  getAllTools,
  getTool,
  getToolsForAgent,
  clearTools,
} from "./registry";
export { routeTool, executeTool, routeAndExecute } from "./router";
export type {
  RouteToolInput,
  RouteToolResult,
} from "./router";

export { calculatorTool } from "./calculator";
export { dateTimeTool } from "./dateTime";
export { liveSearchTool } from "./liveSearch";
export { agricultureTool } from "./agriculture";
export { healthcareTool } from "./healthcare";
export { educationTool } from "./education";
export { transportTool } from "./transport";
export { energyTool } from "./energy";

/**
 * All tools available to the chat pipeline.
 *
 * Order matters: the router executes the FIRST tool whose `canHandle` matches.
 * Domain-specific tools take priority over the generic live-search tool.
 */
export const ALL_TOOLS = [
  calculatorTool,
  dateTimeTool,
  agricultureTool,
  healthcareTool,
  educationTool,
  transportTool,
  energyTool,
  liveSearchTool,
];

/** Registers every built-in tool. Idempotent — safe to call repeatedly. */
export function initializeTools(): void {
  registerTools(ALL_TOOLS);
}