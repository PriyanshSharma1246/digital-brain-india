/**
 * Transport Intelligence — knowledge base.
 *
 * Curated, trust-labelled reference knowledge for transport modes, route
 * guidance, public transport, and road safety. Live traffic data is NEVER
 * fabricated — DBI explicitly reports it as unavailable when no live API is
 * configured.
 */
import type { TransportMode, PublicTransport, RoadSafety } from "./types";

/** Common transport modes within India. */
export const TRANSPORT_MODES: TransportMode[] = [
  {
    name: "Bus (State Transport/Metropolitan)",
    description:
      "Public city and intercity buses operated by state transport corporations.",
    availability: "Widely available across cities and regions.",
    costHint: "Low cost; affordable ticketing via apps or counters.",
  },
  {
    name: "Metro / Urban Rail",
    description:
      "Rapid transit metro systems in major metros (Delhi, Mumbai, Bengaluru, Hyderabad, Chennai, Kolkata).",
    availability: "Available in large metros; expanding network.",
    costHint: "Moderate; contactless smartcard / app fares.",
  },
  {
    name: "Autorickshaw",
    description:
      "Three-wheeled shared and on-demand vehicles in cities and towns.",
    availability: "Common in urban and semi-urban areas.",
    costHint: "Moderate; metered or app-based fares.",
  },
  {
    name: "Indian Railways",
    description:
      "Long-distance passenger rail network connecting cities across India.",
    availability: "Extensive nationwide network.",
    costHint: "Varies; AC/3-tier/sleeper and general classes.",
  },
  {
    name: "Private Cab / Ride-hailing",
    description:
      "App-based cabs (e.g. Ola, Uber, Rapido) available in most cities.",
    availability: "Available in most cities with app connectivity.",
    costHint: "Higher than buses/autorickshaws.",
  },
  {
    name: "Air (Domestic)",
    description:
      "Domestic flights connecting major and regional airports.",
    availability: "Available for long distances; major hubs.",
    costHint: "Highest; prices vary by season.",
  },
];

/** Public transport highlights. */
export const PUBLIC_TRANSPORT: PublicTransport[] = [
  {
    name: "Delhi Metro",
    description: "Network of air-conditioned metro lines across Delhi NCR.",
    coverage: "Delhi and surrounding NCR.",
    note: "Smart-card and app ticketing; last-train times vary by line.",
  },
  {
    name: "State Road Transport Corporations",
    description: "Public bus services connecting cities, towns, and villages.",
    coverage: "Each state operates its own STC/PRTC bus services.",
    note: "Schedules available via state transport portals/apps.",
  },
  {
    name: "Metro Rail Networks (Bengaluru, Mumbai, Hyderabad, Chennai, Kolkata)",
    description: "Modern urban rapid-transit networks under expansion.",
    coverage: "Major metropolitan cities.",
    note: "Check official metro apps for live schedules and fares.",
  },
  {
    name: "Indian Railways",
    description: "National passenger rail network.",
    coverage: "Nationwide.",
    note: "Bookings via IRCTC; check schedules on the Indian Railways site.",
  },
];

/** Road safety reference facts. */
export const ROAD_SAFETY: RoadSafety[] = [
  {
    topic: "Seat Belts & Helmets",
    summary:
      "Always wear a seat belt in cars and a helmet on two-wheelers. These significantly reduce serious injury in crashes.",
  },
  {
    topic: "Speed Limits",
    summary:
      "Observe posted speed limits and reduce speed in school zones, markets, and during poor weather. Excess speed is a leading cause of fatal crashes.",
  },
  {
    topic: "Drink & Drive",
    summary:
      "Never drive after consuming alcohol or intoxicants. Zero-tolerance enforcement and heavy penalties apply under the Motor Vehicles Act.",
  },
  {
    topic: "Pedestrian & CCTV Safety",
    summary:
      "Use zebra crossings and footpaths; avoid using phones while crossing. Red-light cameras and speed cameras are common.",
  },
  {
    topic: "Emergency Number 112",
    summary:
      "For a road emergency or accident, call the national emergency number 112 (or 108/102) and provide the location clearly.",
  },
];

/** Returns transport modes matching the query. */
export function getTransportModes(query: string): TransportMode[] {
  const lower = query.toLowerCase();
  if (/(metro|bus|railway|auto|cab|air|flight|public transport)/.test(lower)) {
    return TRANSPORT_MODES;
  }
  const matched = TRANSPORT_MODES.filter((m) =>
    lower.includes(m.name.toLowerCase().split(" (")[0])
  );
  return matched;
}

/** Returns public transport info matching the query. */
export function getPublicTransport(query: string): PublicTransport[] {
  const lower = query.toLowerCase();
  if (/(metro|bus|public transport|train|railway)/.test(lower)) {
    return PUBLIC_TRANSPORT;
  }
  return [];
}

/** Returns road-safety facts relevant to the query. */
export function getRoadSafety(query: string): RoadSafety[] {
  const lower = query.toLowerCase();
  if (/(safety|helmet|seat belt|speed|drink|crossing|road)/.test(lower)) {
    return ROAD_SAFETY;
  }
  return [];
}