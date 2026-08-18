/**
 * Energy Intelligence — type definitions.
 *
 * Types for electricity information, renewable energy guidance, energy-saving
 * recommendations, EV info, and government energy schemes. Trust-labelled so
 * DBI distinguishes reference knowledge from recommendations and never
 * fabricates live grid data.
 */
export interface ElectricityInfo {
  topic: string;
  summary: string;
}

export interface RenewableSource {
  name: string;
  description: string;
  suitability: string;
  considerations: string;
}

export interface EnergySavingTip {
  title: string;
  detail: string;
}

export interface EvInfo {
  topic: string;
  summary: string;
}

export interface EnergyScheme {
  name: string;
  summary: string;
  eligibility: string;
  source: string;
}