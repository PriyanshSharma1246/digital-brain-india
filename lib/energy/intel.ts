/**
 * Energy Intelligence — one composed pipeline.
 *
 * Given a query, resolves electricity information, renewable energy guidance,
 * energy-saving recommendations, EV info, and government energy schemes —
 * each trust-labelled. Live grid/tariff data is never fabricated.
 */
import type {
  ElectricityInfo,
  RenewableSource,
  EnergySavingTip,
  EvInfo,
  EnergyScheme,
} from "./types";
import {
  getElectricityInfo,
  getRenewableSources,
  getEnergySavingTips,
  getEvInfo,
  getEnergySchemes,
} from "./kb";

export interface EnergyIntelInput {
  /** Original user query (used to auto-detect context). */
  query?: string;
}

export interface EnergyIntel {
  resolved: {
    intent: string;
  };
  electricity: ElectricityInfo[];
  renewables: RenewableSource[];
  savings: EnergySavingTip[];
  evs: EvInfo[];
  schemes: EnergyScheme[];
}

function detectIntent(query: string): string {
  const lower = query.toLowerCase();
  if (/(electricity|bill|tariff|power supply|meter)/.test(lower)) return "electricity";
  if (/(solar|wind|renewable|biogas|hydro|energy source)/.test(lower)) return "renewable-energy";
  if (/(ev|electric vehicle|charging)/.test(lower)) return "electric-vehicles";
  if (/(save|reduce energy|efficiency|tips)/.test(lower)) return "energy-saving";
  if (/(scheme|subsidy|surya ghar|kausum|fame|incentive)/.test(lower)) return "energy-schemes";
  return "general-energy";
}

/** Composes the energy intelligence pipeline. */
export async function getEnergyIntel(
  input: EnergyIntelInput
): Promise<EnergyIntel> {
  const query = input.query ?? "";
  return {
    resolved: { intent: detectIntent(query) },
    electricity: getElectricityInfo(query),
    renewables: getRenewableSources(query),
    savings: getEnergySavingTips(query),
    evs: getEvInfo(query),
    schemes: getEnergySchemes(query),
  };
}