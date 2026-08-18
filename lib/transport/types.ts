/**
 * Transport Intelligence — type definitions.
 *
 * Types for transport information architecture, route guidance, public
 * transport, road safety, and traffic. Live traffic/route data is only ever
 * reported when a real source provides it — DBI never invents traffic data.
 */

/** A transport mode / option. */
export interface TransportMode {
  name: string;
  description: string;
  availability: string;
  costHint: string;
}

/** Route guidance entry. */
export interface RouteGuidance {
  from?: string;
  to?: string;
  modes: TransportMode[];
  note: string;
}

/** Public transport information. */
export interface PublicTransport {
  name: string;
  description: string;
  coverage: string;
  note: string;
}

/** Road safety fact/guidance. */
export interface RoadSafety {
  topic: string;
  summary: string;
}

/** Traffic status — honestly reports availability. */
export interface TrafficStatus {
  live: boolean;
  location: string;
  message: string;
  details?: string[];
}