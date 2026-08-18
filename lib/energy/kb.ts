/**
 * Energy Intelligence — knowledge base.
 *
 * Curated, trust-labelled reference knowledge for electricity information,
 * renewable energy guidance, energy-saving recommendations, EV info, and
 * government energy schemes. Live grid/tariff data is never fabricated.
 */
import type {
  ElectricityInfo,
  RenewableSource,
  EnergySavingTip,
  EvInfo,
  EnergyScheme,
} from "./types";

/** Electricity information topics. */
export const ELECTRICITY_INFO: ElectricityInfo[] = [
  {
    topic: "Electricity Supply & Tariffs in India",
    summary:
      "Electricity is supplied by state distribution companies (DISCOMs). Tariffs vary by state, consumer category (residential, commercial, agricultural), and slab. Bills are available via state DISCOM portals/apps.",
  },
  {
    topic: "Smart Meters",
    summary:
      "India is rolling out smart prepaid meters under National Smart Grid Mission to provide accurate, remote monitoring of consumption and reduce billing errors.",
  },
  {
    topic: "Consumer Rights & Grievances",
    summary:
      "Consumers can raise electricity complaints (billing, supply, outages) with their DISCOM's grievance cell, the Electricity Consumers Cell, or the electricity regulatory commission. The 24x7 toll-free power helpline is 1912 in many states.",
  },
];

/** Renewable energy sources and guidance. */
export const RENEWABLE_SOURCES: RenewableSource[] = [
  {
    name: "Solar (Rooftop)",
    description: "Solar panels on rooftops generate electricity from sunlight.",
    suitability: "Very favourable in most of India given high solar irradiance.",
    considerations: "Requires upfront investment, roof space, and net-metering / grid-connection approval from the DISCOM. Schemes like PM Surya Ghar subsidise it.",
  },
  {
    name: "Solar (Ground-Mounted / Community)",
    description: "Larger solar farms feeding power into the grid; small farmers may partner with developers.",
    suitability: "Good in sunny, open rural land.",
    considerations: "Requires land, financing, and power-purchase agreements; check state policies.",
  },
  {
    name: "Wind Power",
    description: "Wind turbines convert wind into electricity.",
    suitability: "Viable in windy belts (e.g. parts of Gujarat, Tamil Nadu, Karnataka).",
    considerations: "Depends on consistent wind speeds; often used for grid-scale power.",
    },
];

/** Energy-saving recommendations. */
export const ENERGY_SAVING_TIPS: EnergySavingTip[] = [
  {
    title: "Use energy-efficient appliances",
    detail: "Choose 5-star BEE-rated fans, lights (LED), ACs, and appliances to reduce consumption and bills.",
  },
  {
    title: "Optimise cooling & heating",
    detail: "Set ACs to 24-26C, clean filters regularly, use ceiling fans, and insulate to cut cooling load.",
  },
  {
    title: "Switch off & unplug",
    detail: "Turn off lights, fans, and electronics when not in use; unplug chargers and standby devices.",
  },
  {
    title: "Use solar where possible",
    detail: "Rooftop solar with net metering can lower or offset electricity bills under schemes like PM Surya Ghar.",
  },
  {
    title: "Run heavy appliances wisely",
    detail: "Run washing machines, water pumps, and other heavy loads during off-peak hours where applicable.",
  },
];

/** EV information. */
export const EV_INFO: EvInfo[] = [
  {
    topic: "Electric Vehicles (EVs) in India",
    summary:
      "Two-wheelers, three-wheelers, buses, and cars are increasingly available. The FAME scheme and various state policies support EV adoption and charging infrastructure.",
  },
  {
    topic: "EV Charging",
    summary:
      "Charging is done via home chargers (slow) or public fast-charging stations (rapid, growing network). Public charging points exist in cities and along highways.",
  },
  {
    topic: "EV Benefits",
    summary:
      "Lower running costs, reduced emissions, and possible tax/incentive benefits (FAME-II, state incentives, GST benefits) compared to petrol/diesel.",
  },
  {
    topic: "Things to Consider",
    summary:
      "Assess range vs. daily travel, charging availability at home/work, battery warranty, and resale value before purchase.",
  },
];

/** Government energy schemes. */
export const ENERGY_SCHEMES: EnergyScheme[] = [
  {
    name: "PM Surya Ghar: Muft Bijli Yojana",
    summary:
      "Provides subsidies for rooftop solar installations on residential households, helping lower electricity bills.",
    eligibility:
      "Residential consumers with suitable rooftop and a sanctioned meter; apply through the PM Surya Ghar national portal.",
    source: "Ministry of New & Renewable Energy",
  },
  {
    name: "FAME II / FAME India",
    summary:
      "Faster Adoption and Manufacturing of Electric Vehicles (FAME) scheme supports EV purchase subsidies and charging infrastructure.",
    eligibility:
      "Registered EVs meeting specified criteria; incentives vary by vehicle type and under state schemes.",
    source: "Ministry of Heavy Industries",
  },
  {
    name: "KUSUM (PM-KUSUM)",
    summary:
      "Supports solar pumps and grid-connected solar plants for farmers and rural areas.",
    eligibility:
      "Farmers and agricultural users; check PM-KUSUM components and state nodal agencies.",
    source: "Ministry of New & Renewable Energy",
  },
  {
    name: "Pradhan Mantri Ujjwala Yojana (PMUY)",
    summary:
      "Provides clean LPG connections to rural households, reducing dependence on polluting fuels.",
    eligibility:
      "Eligible rural households without an LPG connection, per scheme criteria.",
    source: "Ministry of Petroleum & Natural Gas",
  },
];

/** Returns electricity info relevant to the query. */
export function getElectricityInfo(query: string): ElectricityInfo[] {
  const lower = query.toLowerCase();
  if (/(electricity|bill|tariff|power|meter|supply|billing)/.test(lower)) {
    return ELECTRICITY_INFO;
  }
  return [];
}

/** Returns renewable energy guidance relevant to the query. */
export function getRenewableSources(query: string): RenewableSource[] {
  const lower = query.toLowerCase();
  if (/(solar|renewable|wind|biogas|hydro|energy source)/.test(lower)) {
    return RENEWABLE_SOURCES;
  }
  return [];
}

/** Returns energy-saving tips relevant to the query. */
export function getEnergySavingTips(query: string): EnergySavingTip[] {
  const lower = query.toLowerCase();
  if (/(save|reduce|energy|bill|efficiency|tips|consume)/.test(lower)) {
    return ENERGY_SAVING_TIPS;
  }
  return [];
}

/** Returns EV info relevant to the query. */
export function getEvInfo(query: string): EvInfo[] {
  const lower = query.toLowerCase();
  if (/(ev|electric vehicle|charging|battery|fame)/.test(lower)) {
    return EV_INFO;
  }
  return [];
}

/** Returns energy schemes relevant to the query. */
export function getEnergySchemes(query: string): EnergyScheme[] {
  const lower = query.toLowerCase();
  if (/(scheme|subsidy|solar scheme|ev scheme|kausum|surya ghar|incentive)/.test(lower)) {
    return ENERGY_SCHEMES;
  }
  return [];
}