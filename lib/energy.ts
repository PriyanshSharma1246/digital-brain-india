/**
 * Energy Intelligence — module barrel.
 *
 * Exposes the whole energy intelligence vertical to the rest of DBI
 * (chat agents, tools, API routes, the dashboard) through one import.
 */
export type {
  ElectricityInfo,
  RenewableSource,
  EnergySavingTip,
  EvInfo,
  EnergyScheme,
} from "./energy/types";
export type { EnergyIntelInput, EnergyIntel } from "./energy/intel";

export { getEnergyIntel } from "./energy/intel";

export {
  getElectricityInfo,
  getRenewableSources,
  getEnergySavingTips,
  getEvInfo,
  getEnergySchemes,
  ELECTRICITY_INFO,
  RENEWABLE_SOURCES,
  ENERGY_SAVING_TIPS,
  EV_INFO,
  ENERGY_SCHEMES,
} from "./energy/kb";