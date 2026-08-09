/**
 * Phase 12.3 — Multi-Agent Orchestration barrel.
 */
export * from "./agentTypes";
export { AgentContext } from "./agentCommunication";
export {
  orchestrate,
  derivePlanSteps,
  ROLE_DEFAULTS,
  type OrchestrationOptions,
  type AgentLLMCall,
} from "./orchestrator";
