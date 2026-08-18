/**
 * Transport Intelligence — one composed pipeline.
 *
 * Given a query, resolves transport modes, route guidance, public transport,
 * and road safety. Live traffic/route data is never fabricated: DBI clearly
 * reports it as unavailable when no live API is configured.
 */
import type { TransportMode, PublicTransport, RoadSafety, TrafficStatus } from "./types";
import { getTransportModes, getPublicTransport, getRoadSafety } from "./kb";

export interface TransportIntelInput {
  /** Original user query (used to auto-detect context). */
  query?: string;
  location?: string;
}

export interface TransportIntel {
  resolved: {
    intent: string;
    location?: string;
  };
  modes: TransportMode[];
  publicTransport: PublicTransport[];
  roadSafety: RoadSafety[];
  traffic: TrafficStatus;
}

function detectIntent(query: string): string {
  const lower = query.toLowerCase();
  if (/traffic|jam|congestion|delay/.test(lower)) return "traffic";
  if (/(route|how to reach|from .* to|directions|way)/.test(lower)) return "route-guidance";
  if (/(metro|bus|train|public transport)/.test(lower)) return "public-transport";
  if (/(safety|helmet|seat belt|speed|crossing)/.test(lower)) return "road-safety";
  if (/(transport|travel|commute|mode)/.test(lower)) return "transport-modes";
  return "general-transport";
}

/** Extracts a simple "from X to Y" pair for route guidance, if present. */
function extractRoute(query: string): { from?: string; to?: string } {
  const match = /(?:from\s+|\font\s+)([\w\s]+?)\s+(?:to|→)\s+([\w\s]+?)\s*[?]?$/i.exec(query);
  if (match) return { from: match[1].trim(), to: match[2].trim() };
  return {};
}

/**
 * Traffic status lookup. Live traffic APIs are not configured in this MVP, so
 * this HONESTLY reports unavailability rather than inventing traffic data.
 */
export async function getTrafficStatus(
  query: string,
  location?: string
): Promise<TrafficStatus> {
  const resolved = location?.trim() || "your area";
  return {
    live: false,
    location: resolved,
    message:
      "Live traffic data (congestion, delays, incidents) is not available in this MVP. Please check a real-time navigation app (e.g. Google Maps) or local traffic alerts for current conditions.",
  };
}

/** Composes the transport intelligence pipeline. */
export async function getTransportIntel(
  input: TransportIntelInput
): Promise<TransportIntel> {
  const query = input.query ?? "";
  const route = extractRoute(query);
  return {
    resolved: {
      intent: detectIntent(query),
      location: input.location?.trim() || route.from,
    },
    modes: getTransportModes(query),
    publicTransport: getPublicTransport(query),
    roadSafety: getRoadSafety(query),
    traffic: await getTrafficStatus(query, input.location),
  };
}