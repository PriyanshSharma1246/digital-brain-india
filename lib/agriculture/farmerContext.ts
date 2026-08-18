/**
 * Farmer Context — optional, best-effort detection of context from a query.
 *
 * The assistant must still work when context is missing. If important
 * information is absent, the caller is expected to ask for it or answer
 * generally with clear limitations.
 */
import type { FarmerContext } from "./types";

/** Curated map of states -> common districts/cities (for lightweight detection). */
export const STATE_LOCATIONS: Record<string, string[]> = {
  punjab: ["amritsar", "ludhiana", "patiala", "bathinda", "jalandhar"],
  haryana: ["karnal", "hisar", "rohtak", "panipat", "ambala"],
  "uttar pradesh": [
    "lucknow",
    "kanpur",
    "varanasi",
    "meerut",
    "agra",
    "bareilly",
  ],
  madhya: [
    "indore",
    "bhopal",
    "gwalior",
    "jabalpur",
    "ratlam",
    "ujjain",
    "morena",
    "vidisha",
    "chhindwara",
    "sagar",
    "rewa",
    "sarni",
    "seoni",
    "satna",
    "mandla",
    "dhar",
    "khargone",
  ],
  maharashtra: ["mumbai", "pune", "nagpur", "aurangabad", "nashik", "kolhapur"],
  gujarat: ["ahmedabad", "surat", "rajkot", "vadodara"],
  rajasthan: ["jaipur", "jodhpur", "udaipur", "kota"],
  bihar: ["patna", "gaya", "muzaffarpur"],
  "west bengal": ["kolkata", "barddhaman", "hooghly"],
  odisha: ["bhubaneswar", "cuttack"],
  "tamil nadu": ["chennai", "coimbatore", "madurai", "salem"],
  telangana: ["hyderabad", "warangal", "karimnagar"],
  "andhra pradesh": ["vijayawada", "guntur", "visakhapatnam"],
  karnataka: ["bengaluru", "mysuru", "belagavi", "hubballi"],
  uttarakhand: ["dehradun", "haridwar", "nainital"],
  "himachal pradesh": ["shimla", "kangra"],
  assam: ["guwahati", "jorhat"],
};
const SEASON_KEYWORDS: Array<[string, string]> = [
  ["kharif", "kharif"],
  ["monsoon", "kharif"],
  ["rabi", "rabi"],
  ["winter", "rabi"],
  ["zaid", "zaid"],
  ["summer", "zaid"],
];
const IRRIGATION_KEYWORDS = [
  "irrigate",
  "irrigation",
  "drip",
  "water supply",
  "canal",
];
const CROP_KEYWORDS: Array<[string, string]> = [
  ["wheat", "wheat"],
  ["gehu", "wheat"],
  ["ghehu", "wheat"],
  ["गेहूं", "wheat"],
  ["गेहुँ", "wheat"],
  ["rice", "rice"],
  ["paddy", "rice"],
  ["chawal", "rice"],
  ["चावल", "rice"],
  ["maize", "maize"],
  ["makka", "maize"],
  ["मक्का", "maize"],
  ["cotton", "cotton"],
  ["kapas", "cotton"],
  ["कपास", "cotton"],
  ["sugarcane", "sugarcane"],
  ["ganna", "sugarcane"],
  ["गन्ना", "sugarcane"],
  ["groundnut", "groundnut"],
  ["moongphali", "groundnut"],
  ["मूंगफली", "groundnut"],
  ["soybean", "soybean"],
  ["soyabean", "soybean"],
  ["soya", "soybean"],
  ["सोयाबीन", "soybean"],
  ["mustard", "mustard"],
  ["sarson", "mustard"],
  ["सरसों", "mustard"],
  ["chickpea", "chickpea"],
  ["chana", "chickpea"],
  ["चना", "chickpea"],
  ["millet", "millet"],
  ["bajra", "millet"],
  ["बाजरा", "millet"],
  ["tomato", "tomato"],
  ["tamatar", "tomato"],
  ["टमाटर", "tomato"],
  ["potato", "potato"],
  ["alu", "potato"],
  ["आलू", "potato"],
];

/**
 * Best-effort extraction of farmer context from free text. Only fills the
 * fields it can detect; missing fields are left undefined.
 */
export function parseFarmerContext(query: string | undefined): FarmerContext {
  if (!query) return {};
  const text = query.toLowerCase();
  const context: FarmerContext = {};

  for (const [state, cities] of Object.entries(STATE_LOCATIONS)) {
    if (text.includes(state)) {
      context.state = titleCase(state);
      const city = cities.find((c) => text.includes(c));
      if (city) {
        context.district = titleCase(city);
        context.location = titleCase(city);
      }
      break;
    }
  }
  if (!context.location) {
    for (const cities of Object.values(STATE_LOCATIONS)) {
      const city = cities.find((c) => text.includes(c));
      if (city) {
        context.location = titleCase(city);
        context.district = titleCase(city);
        break;
      }
    }
  }

  const crops: string[] = [];
  for (const [kw, value] of CROP_KEYWORDS) {
    if (text.includes(kw) && !crops.includes(value)) crops.push(value);
  }
  if (crops.length) context.crops = crops;

  for (const [state, season] of SEASON_KEYWORDS) {
    if (text.includes(state)) {
      context.season = season;
      break;
    }
  }
  if (IRRIGATION_KEYWORDS.some((kw) => text.includes(kw))) {
    context.irrigationAvailable = true;
  }

  return context;
}

/** Returns the fields that are useful but missing, so the assistant can ask. */
export function missingContext(query: string | undefined): string[] {
  const found = parseFarmerContext(query);
  const missing: string[] = [];
  if (!found.location && !found.state)
    missing.push("location (city or district)");
  if (!found.crops || found.crops.length === 0) missing.push("crop");
  return missing;
}

/** Formats a FarmerContext into a compact prompt block. */
export function formatFarmerContext(context: FarmerContext): string {
  if (!context || Object.keys(context).length === 0)
    return "No farmer context provided.";
  const parts: string[] = [];
  if (context.state) parts.push(`State: ${context.state}`);
  if (context.district) parts.push(`District: ${context.district}`);
  if (context.location) parts.push(`Location: ${context.location}`);
  if (context.crops?.length) parts.push(`Crops: ${context.crops.join(", ")}`);
  if (context.season) parts.push(`Season: ${context.season}`);
  if (context.landSizeAcres !== undefined)
    parts.push(`Land: ${context.landSizeAcres} acres`);
  if (context.soilType) parts.push(`Soil: ${context.soilType}`);
  if (context.irrigationAvailable !== undefined)
    parts.push(
      `Irrigation available: ${context.irrigationAvailable ? "yes" : "no"}`,
    );
  if (context.farmingPreference)
    parts.push(`Preference: ${context.farmingPreference}`);
  return parts.join("; ");
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
