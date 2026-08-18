/**
 * Transport Intelligence — module barrel.
 *
 * Exposes the whole transport intelligence vertical to the rest of DBI
 * (chat agents, tools, API routes, the dashboard) through one import.
 */
export type {
  TransportMode,
  RouteGuidance,
  PublicTransport,
  RoadSafety,
  TrafficStatus,
} from "./transport/types";
export type { TransportIntelInput, TransportIntel } from "./transport/intel";

export { getTransportIntel, getTrafficStatus } from "./transport/intel";

export {
  getTransportModes,
  getPublicTransport,
  getRoadSafety,
  TRANSPORT_MODES,
  PUBLIC_TRANSPORT,
  ROAD_SAFETY,
} from "./transport/kb";