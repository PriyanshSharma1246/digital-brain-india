/**
 * Agriculture Intelligence — scoped types.
 *
 * Kept deliberately small and Agriculture-focused. The trust-label concept is
 * essential (DBI must distinguish FACT / DATA / PREDICTION / AI-REASONING /
 * RECOMMENDATION), so it lives here rather than in a generic abstraction.
 */

/** Trust labels used on every piece of Agriculture output. */
export type AgriDataCategory =
  | "fact" // source-backed fact
  | "data" // observed / live data (e.g. a weather reading)
  | "prediction" // forward-looking estimate (model / statistical / rules)
  | "ai-reasoning" // inference drawn by an AI from the available inputs
  | "recommendation"; // advice DBI issues given the inputs

/** Severity of an agriculture alert. */
export type AlertSeverity = "info" | "watch" | "warning" | "severe";

/** Source attribution for agriculture facts / alerts / recommendations. */
export interface AgriSource {
  name: string;
  url?: string;
}

/** A single agriculture alert (never fabricated — only emitted from real inputs). */
export interface AgriAlert {
  id: string;
  title: string;
  message: string;
  severity: AlertSeverity;
  /** Location the alert applies to, when known. */
  location?: string;
  /** Epoch-ms timestamp of when the alert was derived. */
  timestamp: number;
  /** What the alert is grounded in ("data" for live weather, etc.). */
  basis: AgriDataCategory;
  source?: AgriSource;
  recommendedAction?: string;
}

/** Optional farmer context. The assistant still works when fields are absent. */
export interface FarmerContext {
  /** Indian state, e.g. "Punjab". */
  state?: string;
  /** District, e.g. "Ludhiana". */
  district?: string;
  /** City / locality used for weather resolution. */
  location?: string;
  /** Crops currently grown, e.g. ["wheat"]. */
  crops?: string[];
  /** Season, e.g. "rabi" | "kharif" | "zaid". */
  season?: string;
  /** Land holding in acres. */
  landSizeAcres?: number;
  /** Dominant soil type, e.g. "alluvial". */
  soilType?: string;
  /** Whether irrigation infrastructure is available. */
  irrigationAvailable?: boolean;
  /** Farming preference, e.g. "organic". */
  farmingPreference?: string;
  notes?: string;
}
