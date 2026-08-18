/**
 * Healthcare Intelligence — knowledge base.
 *
 * Static, curated, trust-labelled reference knowledge for public health,
 * common diseases, government health schemes, and emergency guidance.
 * Nothing here fabricates medical facts — all entries are general,
 * widely-published public-health information intended for education, and
 * always defer to a qualified medical professional for diagnosis/treatment.
 */
import type {
  DiseaseInfo,
  PublicHealth,
  GovernmentScheme,
  NearbyHealthcareResult,
} from "./types";

/** Common diseases with general public-health fact sheets. */
export const DISEASES: DiseaseInfo[] = [
  {
    name: "Dengue",
    description:
      "A mosquito-borne viral infection transmitted by Aedes mosquitoes, common during the rainy season in India. Symptoms include high fever, severe headache, pain behind the eyes, joint and muscle pain, rash, and mild bleeding.",
    prevention:
      "Prevent mosquito breeding: remove standing water, use mosquito nets and repellents, wear long-sleeved clothing, and keep surroundings clean.",
    whenToSeekCare:
      "Seek urgent medical care if you develop severe abdominal pain, persistent vomiting, bleeding, or breathing difficulty.",
    severity: "high",
  },
  {
    name: "Malaria",
    description:
      "A mosquito-borne disease caused by Plasmodium parasites and transmitted by Anopheles mosquitoes. Symptoms include fever, chills, sweats, headache, nausea, and body aches, typically in cycles.",
    prevention:
      "Use insecticide-treated bed nets, indoor residual spraying, mosquito repellents, and seek prompt testing at a health facility.",
    whenToSeekCare:
      "Seek medical care immediately if you have fever and have recently travelled to a malaria-endemic area.",
    severity: "high",
  },
  {
    name: "Chikungunya",
    description:
      "A viral disease transmitted by Aedes mosquitoes. Characterised by sudden fever and severe joint pain that can persist for weeks or months.",
    prevention:
      "Same as dengue — eliminate mosquito breeding sites and protect against mosquito bites.",
    whenToSeekCare:
      "Seek care for persistent joint pain or high fever lasting more than a few days.",
    severity: "medium",
  },
  {
    name: "Tuberculosis (TB)",
    description:
      "A bacterial infection, mainly of the lungs, spread through the air. Symptoms include a persistent cough (over 2 weeks), coughing up blood, chest pain, fever, night sweats, and weight loss. TB is curable with proper treatment.",
    prevention:
      "Follow the full course of TB treatment, ensure good ventilation, BCG vaccination for children, and early testing for symptoms.",
    whenToSeekCare:
      "Get tested at a government health centre if you have a cough lasting more than 2 weeks or any TB symptom.",
    severity: "medium",
  },
  {
    name: "Diabetes (Type 2)",
    description:
      "A chronic condition where the body does not use insulin properly, leading to high blood sugar. Risk factors include obesity, physical inactivity, family history, and poor diet.",
    prevention:
      "Maintain a healthy weight, eat a balanced diet low in sugar, exercise regularly, and get periodic blood sugar screening.",
    whenToSeekCare:
      "Consult a doctor if you experience increased thirst, frequent urination, unexplained weight loss, or extreme fatigue.",
    severity: "medium",
  },
  {
    name: "Common Cold",
    description:
      "A mild viral infection of the nose and throat. Symptoms include a runny or blocked nose, sneezing, sore throat, mild cough, and low-grade fever. Usually resolves on its own in a week.",
    prevention:
      "Wash hands frequently, avoid close contact with infected people, and maintain good hygiene.",
    whenToSeekCare:
      "Seek care if symptoms worsen, last more than 10 days, or are accompanied by a high fever.",
    severity: "low",
  },
  {
    name: "Malnutrition",
    description:
      "A condition resulting from inadequate or unbalanced nutrition, affecting growth and immunity, particularly among children and pregnant women. Includes underweight, stunting, wasting, and micronutrient deficiencies.",
    prevention:
      "Ensure a balanced diet with adequate calories, protein, fruits, vegetables, and micronutrients; promote breastfeeding and supplementary nutrition for children.",
    whenToSeekCare:
      "Visit an anganwadi or health centre for growth monitoring and nutrition support.",
    severity: "medium",
  },
];

/** Public-health topics relevant to the general population. */
export const PUBLIC_HEALTH: PublicHealth[] = [
  {
    topic: "Vaccination / Immunisation",
    summary:
      "India's Universal Immunisation Programme provides free vaccines against TB, diphtheria, pertussis, tetanus, polio, measles, and hepatitis B. Children should follow the national immunisation schedule at health centres.",
    source: "Ministry of Health and Family Welfare",
  },
  {
    topic: "Sanitation & Clean Water",
    summary:
      "Handwashing with soap, safe drinking water, and proper sanitation significantly reduce diarrhoea, cholera, and other water-borne diseases. Use clean, boiled, or treated water.",
    source: "Ministry of Health and Family Welfare / WHO India",
  },
  {
    topic: "Maternal & Child Health",
    summary:
      "Antenatal care, institutional delivery, breastfeeding, and child immunisation improve maternal and child survival. Schemes such as Janani Suraksha Yojana support safe delivery.",
    source: "Ministry of Health and Family Welfare",
  },
  {
    topic: "Non-Communicable Diseases (NCD)",
    summary:
      "Heart disease, diabetes, cancer, and chronic respiratory disease are the leading causes of death in India. Regular screening, healthy diet, exercise, and not smoking help prevent NCDs.",
    source: "WHO India / Ministry of Health",
  },
  {
    topic: "Mental Health",
    summary:
      "Mental health conditions (anxiety, depression) are common and treatable. Seek help early through counsellors, helplines, or a qualified professional. KIRAN (mental health helpline 1800-599-0019) is a national support line.",
    source: "Ministry of Health / Tele-MANAS",
  },
];

/** Government health schemes (verifiable, general information). */
export const GOVERNMENT_SCHEMES: GovernmentScheme[] = [
  {
    name: "Ayushman Bharat Pradhan Mantri Jan Arogya Yojana (PM-JAY)",
    summary:
      "Provides health cover of up to ₹5 lakh per family per year for secondary and tertiary hospitalisation, for eligible beneficiary families identified by SECC data.",
    eligibility:
      "Eligible families listed in the SECC (Socio-Economic Caste Census) database. Verify eligibility at the official PM-JAY portal.",
    source: "National Health Authority / PM-JAY",
  },
  {
    name: "Janani Suraksha Yojana (JSY)",
    summary:
      "A cash transfer scheme to reduce maternal and infant mortality by promoting institutional delivery among pregnant women in lower-income households.",
    eligibility:
      "Pregnant women who deliver in a government facility. Amounts vary by state and rural/urban status.",
    source: "Ministry of Health and Family Welfare",
  },
  {
    name: "National Tuberculosis Elimination Programme (NTEP)",
    summary:
      "Provides free diagnosis and treatment of tuberculosis, including the Nikshay Poshan Yojana nutritional support for TB patients.",
    eligibility:
      "All TB patients in India can access free diagnosis, treatment, and nutritional support.",
    source: "Ministry of Health and Family Welfare",
  },
  {
    name: "National Health Mission (NHM)",
    summary:
      "Strengthens public health systems, ASHA workers, and health services, especially in rural areas, to improve access to quality healthcare.",
    eligibility:
      "Benefits community health services and programmes across urban and rural India.",
    source: "National Health Mission",
  },
  {
    name: "Pradhan Mantri Swasthya Suraksha Yojana (PMSSY)",
    summary:
      "Sets up AIIMS and upgrades government medical colleges and hospitals to improve tertiary healthcare and medical education.",
    eligibility:
      "Public healthcare infrastructure programme benefiting patients at upgraded institutions.",
    source: "Ministry of Health and Family Welfare",
  },
];

/** Curated emergency guidance (general first-aid / when to seek urgent care). */
export const EMERGENCY_GUIDANCE =
  "If you or someone near you is experiencing a medical emergency (chest pain, difficulty breathing, severe bleeding, unconsciousness, suspected stroke, or signs of severe dehydration), call the national emergency number 112 (or 108 ambulance/102 in many states) immediately or go to the nearest hospital emergency department. Do not delay urgent care while browsing for information.";

/** Possible locations that could host live nearby-healthcare data. */
export const STATE_LOCATIONS: string[] = [
  "delhi",
  "mumbai",
  "bengaluru",
  "chennai",
  "kolkata",
  "hyderabad",
  "pune",
  "jaipur",
  "lucknow",
];

/** Detects a location token within a query (case-insensitive substring). */
export function detectLocation(query: string, location?: string): string | undefined {
  if (location?.trim()) return location.trim();
  const lower = query.toLowerCase();
  const match = STATE_LOCATIONS.find((place) => lower.includes(place));
  return match;
}

/**
 * Nearby healthcare lookup. This is deliberately NOT fabricating data — live
 * location-based facility data (hospital name/type/distance) is only returned
 * when a real source provides it. We honestly mark it unavailable unless a
 * location is detected, in which case we clearly label it unavailable since
 * no live facility API is configured.
 */
export async function getNearbyHealthcare(
  query: string,
  location?: string
): Promise<NearbyHealthcareResult> {
  const resolved = detectLocation(query, location);
  if (!resolved) {
    return {
      available: false,
      location: "",
      message:
        "No location could be detected from your query. Live nearby-healthcare data is unavailable — please search for a specific city or use a dedicated health-facility service.",
    };
  }
  return {
    available: false,
    location: resolved,
    message:
      "Live nearby-healthcare facility data is not available in this MVP. For urgent care dial 112/108, or check the National Health Mission / facility locators for your area.",
  };
}

/** Returns fact sheets for diseases matching the query keywords. */
export function getDiseases(query: string): DiseaseInfo[] {
  const lower = query.toLowerCase();
  const matched = DISEASES.filter((d) => lower.includes(d.name.toLowerCase()));
  // If the query names a specific disease, return it; otherwise return a
  // small general overview only when the query looks health-related.
  if (matched.length > 0) return matched;
  if (/\b(symptom|disease|fever|sick|ill|condition|health)\b/.test(lower)) {
    return DISEASES.slice(0, 3);
  }
  return [];
}

/** Returns public-health topics relevant to the query. */
export function getPublicHealth(query: string): PublicHealth[] {
  const lower = query.toLowerCase();
  const matched = PUBLIC_HEALTH.filter((p) =>
    lower.includes(p.topic.toLowerCase())
  );
  if (matched.length > 0) return matched;
  if (/health|wellness|prevent|nutrition|vaccin|sanitation/.test(lower)) {
    return PUBLIC_HEALTH.slice(0, 3);
  }
  return [];
}

/** Returns government schemes relevant to the query. */
export function getGovernmentSchemes(query: string): GovernmentScheme[] {
  const lower = query.toLowerCase();
  const matched = GOVERNMENT_SCHEMES.filter((s) =>
    lower.includes(s.name.toLowerCase().split("(")[0].trim())
  );
  // Health-scheme queries get the full scheme list.
  if (/\b(scheme|ayushman|insurance|benefit|cover)\b/.test(lower)) {
    return GOVERNMENT_SCHEMES;
  }
  return matched;
}

/** Returns emergency guidance when the query signals urgency. */
export function getEmergencyGuidance(query: string): string | undefined {
  const lower = query.toLowerCase();
  if (/\b(emergency|urgent|severe|immediate|severe bleeding)\b/.test(lower)) {
    return EMERGENCY_GUIDANCE;
  }
  return undefined;
}

