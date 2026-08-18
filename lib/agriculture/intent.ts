/**
 * Agriculture Intent Classification.
 *
 * Classifies a user query into a specific agriculture intent BEFORE any
 * data is fetched or formatted. This is the "intent-first" gate that keeps
 * the Agriculture assistant from blindly producing the full intelligence
 * report for every question.
 *
 * The classifier is keyword-based (matching the style of the existing
 * farmerContext / aiRouter modules) and is synchronous + side-effect free,
 * so it can also be used by the chat route for image-handling decisions.
 */
import { parseFarmerContext } from "./farmerContext";

/**
 * The specific agriculture intent the user is expressing.
 *
 * - crop_identification: identifying a crop/plant from an image or description
 * - irrigation_decision:  whether / when to irrigate a crop
 * - crop_recommendation:  which crop to grow / plant / sow
 * - weather:              current weather or rainfall forecast
 * - pest_disease:         what is wrong / pest / disease diagnosis
 * - soil:                 soil type, health, nutrients
 * - yield:                expected yield / production
 * - market:               price / mandi / market rate
 * - schemes:              government schemes (PM-KISAN, KCC, PMFBY, etc.)
 * - general_info:         general information about a crop or practice
 */
export type AgriIntent =
  | "crop_identification"
  | "irrigation_decision"
  | "crop_recommendation"
  | "weather"
  | "pest_disease"
  | "soil"
  | "yield"
  | "market"
  | "schemes"
  | "general_info";

/** Result of intent classification. */
export interface IntentResult {
  /** The classified intent. */
  intent: AgriIntent;
  /** Whether the user asked for a concise or detailed answer. */
  detailLevel: "concise" | "detailed";
  /** Crop detected from the query text (if any). */
  crop?: string;
  /** Location detected from the query text (if any). */
  location?: string;
  /** Season detected from the query text (if any). */
  season?: string;
  /** Soil type detected from the query text (if any). */
  soilType?: string;
  /** Fields required for the intent but not detectable from the query. */
  missing: string[];
  /** True when the intent may require analyzing an uploaded image. */
  imageNeeded: boolean;
}

/**
 * Farmer Context — optional, best-effort detection of context from a query.
 *
 * The assistant must still work when context is missing. If important
 * information is absent, the caller is expected to ask for it or answer
 * generally with clear limitations.
 */

/** Keywords that signal the user wants a longer, more thorough answer. */
const DETAILED_KEYWORDS = [
  "detailed", "detail", "in depth", "in-depth", "comprehensive",
  "full analysis", "all about", "explain", "thorough", "break down",
  "breakdown", "step by step",
];

/** Intent → keywords and priority (higher = more specific, checked first). */
interface IntentRule {
  intent: AgriIntent;
  patterns: string[];
  priority: number;
}

const INTENT_RULES: IntentRule[] = [
  {
    intent: "schemes",
    priority: 10,
    patterns: [
      "pm-kisan", "pmfby", "kcc", "kisan credit card", "pradhan mantri",
      "scheme", "subsidy", "benefit", "crop insurance", "government scheme",
      "government help", "govt scheme", "assistance",
      "yojana", "sarkari", "किसान योजना", "योजना", "सरकारी", "अनुदान",
    ],
  },
  {
    intent: "crop_identification",
    priority: 9,
    patterns: [
      "what crop is this", "which crop is this", "what plant is this",
      "identify this crop", "identify the crop", "identify this plant",
      "identify the plant", "what is this crop", "what is this plant",
      "is this a crop", "is this a plant", "can you identify",
      "help me identify", "identify this", "what crop is in",
      "identify from image", "ye kya hai", "yeh kya hai", "ye kya",
      "what is this", "kya cheez hai", "यह क्या है",
    ],
  },
  {
    intent: "pest_disease",
    priority: 8,
    patterns: [
      "what is wrong", "what's wrong", "what is happening",
      "pest", "disease", "insect", "bug", "damaged", "symptom",
      "affected", "infestation", "blight", "rust", "mildew", "larva",
      "attacked", "pest problem", "disease problem",
      "keeda", "kida", "rog", "kharab", "bimari", "बीमारी", "कीड़ा",
      "कीट", "रोग", "खराब", "लग गया", "हो गया",
    ],
  },
  {
    intent: "irrigation_decision",
    priority: 7,
    patterns: [
      "irrigat", "should i water", "when to water", "water schedul",
      "need to water", "water the crop", "drainage", "drip irrigation",
      "sprinkler", "should i irrigate", "irrigation today", "irrigate today",
      "pani", "paani", "पानी", "सिंचाई", "सिचाई", "कब दें", "कब डालें",
      "सींच", "પાણી",
    ],
  },
  {
    intent: "weather",
    priority: 6,
    patterns: [
      "rain", "rainfall", "weather", "forecast", "temperature",
      "climate", "how much rain", "rain tomorrow", "rain today",
      "rain expected", "will it rain", "how hot", "how cold",
      "barish", "mausam", "बारिश", "मौसम", "वर्षा", "होगी", "होगा",
    ],
  },
  {
    intent: "crop_recommendation",
    priority: 5,
    patterns: [
      "what crop should i grow", "what to plant", "best crop for",
      "which crop to plant", "which crop should", "grow this season",
      "crops to grow", "what should i cultivate", "what crop to sow",
      "what crop should i plant", "which crop is better", "what can i grow",
      "what are the best crops", "cultivate this season",
      "lagau", "lagaye", "ugau", "ugaye", "ugana", "lagana", "boo",
      "konsi fasal", "kaun si fasal", "kaunsi fasal", "kya fasal",
      "kya lagaye", "kya boo", "kya ugaye", "फसल लगा", "फसल उगा",
      "कौन सी फसल", "क्या फसल", "लगाऊं", "लगाएं", "उगाऊं",
      "उगाएं", "क्या लगाऊं", "बोऊं",
    ],
  },
  {
    intent: "soil",
    priority: 4,
    patterns: [
      "soil", "dirt", "earth", "soil type", "soil health", "soil test",
      "fertility", "ph of soil", "nutrient", "soil condition",
      "mitti", "मिट्टी", "black soil", "kaali mitti",
    ],
  },
  {
    intent: "yield",
    priority: 3,
    patterns: [
      "yield", "production", "how much output", "harvest amount",
      "expected yield", "crop yield", "tonnes per hectare", "t/ha",
    ],
  },
  {
    intent: "market",
    priority: 2,
    patterns: [
      "price", "mandi", "market rate", "selling price", "buying price",
      "cost of", "how much does", "rate today", "market price",
      "bhav", "daam", "keemat", "kimaat", "rate", "soyabean",
      "मंडी", "भाव", "कीमत", "दाम", "क्या रेट",
    ],
  },
  {
    intent: "general_info",
    priority: 1,
    patterns: [
      "tell me about", "what is", "information about", "know about",
      "all about", "about", "maize", "wheat", "rice", "cotton",
      "sugarcane", "groundnut", "soybean", "mustard", "millet", "bajra",
      "tomato", "potato", "farming", "cultivation",
      "kheti", "batao", "के बारे में", "खेती", "बताओ",
    ],
  },
];

/** Detects whether the user wants a concise or detailed answer. */
function detectDetailLevel(query: string): "concise" | "detailed" {
  const text = query.toLowerCase();
  return DETAILED_KEYWORDS.some((kw) => text.includes(kw))
    ? "detailed"
    : "concise";
}

/** Returns the list of required parameters for a given intent. */
function requiredMissingForIntent(
  intent: AgriIntent,
  query: string
): string[] {
  const context = parseFarmerContext(query);
  const missing: string[] = [];

  switch (intent) {
    case "irrigation_decision":
      if (!context.location) missing.push("location (city or district)");
      if (!context.crops || context.crops.length === 0)
        missing.push("crop");
      break;
    case "crop_recommendation":
      if (!context.location && !context.season)
        missing.push("location (city/district) or season");
      break;
    case "weather":
      if (!context.location) missing.push("location (city or district)");
      break;
    case "pest_disease":
    case "yield":
    case "market":
    case "general_info":
      if (!context.crops || context.crops.length === 0)
        missing.push("crop");
      break;
    case "crop_identification":
    case "soil":
      break;
  }

  return missing;
}

/**
 * Classifies an agriculture query into a specific intent.
 *
 * Checks keyword patterns in priority order (most specific first). If no
 * pattern matches, falls back to `general_info`.
 */
export function classifyIntent(query: string | undefined): IntentResult {
  if (!query || !query.trim()) {
    return {
      intent: "general_info",
      detailLevel: "concise",
      missing: [],
      imageNeeded: false,
    };
  }

  const text = query.toLowerCase().trim();
  const detailLevel = detectDetailLevel(query);
  const context = parseFarmerContext(query);

  const IMAGE_PATTERNS = [
    "what crop is this", "which crop is this", "what plant is this",
    "identify this crop", "identify the crop", "identify this plant",
    "identify the plant", "what is this crop", "what is this plant",
    "is this a crop", "is this a plant", "can you identify",
    "help me identify", "identify this", "what crop is in",
    "identify from image",
  ];
  const imageNeededFlag = IMAGE_PATTERNS.some((p) => text.includes(p));

  const scored = INTENT_RULES.map((rule) => ({
    intent: rule.intent,
    priority: rule.priority,
    matched: rule.patterns.some((p) => text.includes(p)),
  }))
    .filter((s) => s.matched)
    .sort((a, b) => b.priority - a.priority);

  let intent: AgriIntent;
  if (scored.length > 0) {
    intent = scored[0].intent;
  } else {
    intent = "general_info";
  }

  const effectiveImageNeeded =
    intent === "crop_identification" ? imageNeededFlag : false;

  const missing =
    intent === "crop_identification" && imageNeededFlag
      ? []
      : requiredMissingForIntent(intent, query);

  return {
    intent,
    detailLevel,
    crop: context.crops?.[0],
    location: context.location,
    season: context.season,
    soilType: context.soilType,
    missing,
    imageNeeded: effectiveImageNeeded,
  };
}