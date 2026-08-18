/**
 * Market Intelligence.
 *
 * DBI never invents prices. Reliable live market data requires a configured,
 * credible source (e.g. e-NAM / agmarknet). Until one is configured, this
 * module honestly reports that live prices are not available instead of
 * fabricating them.
 */
import type { AgriSource } from "./types";

export interface MarketInfo {
  crop: string;
  /** True only when live, reliable prices were actually returned. */
  available: boolean;
  /** Price data (only present when available === true). */
  price?: { currency: string; unit: string; price: number; asOn?: string };
  note: string;
  basis: "data" | "fact";
  source?: AgriSource;
}

/**
 * Live market price retrieval (credentialled/configured source).
 *
 * IMPORTANT: no live Indian mandi source is configured yet, so this returns a
 * clear "not available" response. When a reliable source (e-NAM/agmarknet) is
 * configured, wire it here and surface `available: true` with real prices.
 */
export async function getMarketInfo(crop: string): Promise<MarketInfo> {
  // Placeholder for a future configured live market connector.
  // Deliberately returns no fabricated prices today.
  return {
    crop,
    available: false,
    note: "Live market prices are not currently available. DBI does not display made-up prices. This feature becomes available once a reliable, configured market-data source (e.g. e-NAM or agmarknet) is connected.",
    basis: "fact",
    source: { name: "e-NAM (enam.gov.in) — not yet configured" },
  };
}
