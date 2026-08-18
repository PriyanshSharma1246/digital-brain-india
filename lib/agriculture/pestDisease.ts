/**
 * Pest & Disease Intelligence — knowledge of common crop pests/diseases in
 * India. This is static, trusted reference knowledge (sources: ICAR / state
 * agriculture departments). Symptoms, prevention and treatment are presented
 * as reference guidance ("fact"), not live outbreak data.
 */
import type { AgriSource } from "./types";
import { getCrop } from "./crops";

export interface PestDiseaseInfo {
  name: string;
  /** Which crop(s) this affects. */
  affectedCrops: string[];
  symptoms: string;
  prevention: string;
  treatment: string;
  source: AgriSource;
}

/** Curated reference list covering India's common crop pests/diseases. */
export const PEST_DISEASES: PestDiseaseInfo[] = [
  {
    name: "Aphids",
    affectedCrops: ["wheat", "mustard", "tomato", "chickpea"],
    symptoms:
      "Curled/deformed leaves, sticky honeydew, distorted new growth; large clusters of small insects on undersides.",
    prevention:
      "Scout regularly; encourage natural predators (ladybugs); avoid excess nitrogen fertiliser.",
    treatment:
      "Wash with water jet; use insecticidal soap or neem-based sprays. Consult local agriculture dept for approved pesticides.",
    source: {
      name: "ICAR / State Agriculture Department guidance",
      url: "https://icar.org.in",
    },
  },
  {
    name: "Rice blast (Magnaporthe)",
    affectedCrops: ["rice"],
    symptoms:
      "Diamond/spindle-shaped lesions on leaves with grey centre and brown margin; neck blast on panicle can cause grain loss.",
    prevention:
      "Use resistant varieties; avoid dense planting and excess nitrogen; maintain balanced water management.",
    treatment:
      "Blast management with approved fungicides per local advisory; remove infected debris. Verify recommendation locally.",
    source: {
      name: "ICAR-Directorate of Rice Research",
      url: "https://drr.icar.gov.in",
    },
  },
  {
    name: "Yellow rust (Puccinia striiformis)",
    affectedCrops: ["wheat"],
    symptoms:
      "Yellow pustules in stripes on leaves; can spread quickly in cool, moist weather.",
    prevention:
      "Grow resistant varieties; early sowing in recommended window; avoid excessive nitrogen.",
    treatment:
      "Apply approved fungicides early at first sign; monitor regularly. Follow KVK/agri-dept advisories.",
    source: {
      name: "ICAR-Indian Institute of Wheat & Barley Research",
      url: "https://iiwbr.icar.gov.in",
    },
  },
  {
    name: "Pink bollworm",
    affectedCrops: ["cotton"],
    symptoms:
      "Larva bores into cotton bolls; rosette flowers; stained, damaged lint; 'double-seed' damage.",
    prevention:
      "Use Bt cotton, synchronised sowing, pheromone traps, and timely destruction of crop residue.",
    treatment:
      "Integrated pest management; use recommended insecticides at threshold levels per local advisory.",
    source: {
      name: "Central Institute for Cotton Research",
      url: "https://cicr.icar.gov.in",
    },
  },
  {
    name: "Late blight (Phytophthora infestans)",
    affectedCrops: ["potato", "tomato"],
    symptoms:
      "Water-soaked lesions, dark blotches with pale green/yellow halo; white fungal growth on leaf underside in wet weather.",
    prevention:
      "Resistant cultivars; avoid overhead irrigation; ensure good airflow; remove infected plants.",
    treatment:
      "Approved protective + systemic fungicides applied carefully; destroy infected plant material. Confirm locally.",
    source: {
      name: "ICAR-Central Potato Research Institute",
      url: "https://cpri.icar.gov.in",
    },
  },
  {
    name: "Fall armyworm",
    affectedCrops: ["maize"],
    symptoms:
      "Chewed foliage, ragged feeding near whorl; sawdust-like frass; large caterpillars with inverted 'Y' on head.",
    prevention:
      "Early detection + scouting; intercropping; use resistant hybrids and pheromone traps.",
    treatment:
      "Mechanical removal of egg masses; approved insecticides/biopesticides per local advisory.",
    source: {
      name: "ICAR-National Bureau of Agricultural Insect Resources",
      url: "https://nbair.icar.gov.in",
    },
  },
];

/** Returns pests/diseases relevant to a crop. */
export function pestRiskForCrop(crop: string | undefined): PestDiseaseInfo[] {
  if (!crop) return PEST_DISEASES;
  // Match by crop id / alias so e.g. "wheat" or "gehu" both work.
  const profile = getCrop(crop);
  const cropName = (profile?.name ?? crop).toLowerCase();
  const cropId = profile?.id ?? crop.toLowerCase();
  return PEST_DISEASES.filter(
    (p) =>
      p.affectedCrops.includes(cropId) ||
      p.affectedCrops.some((c) => cropName.includes(c) || c.includes(cropName)),
  );
}

/** Formats pest knowledge into prompt-ready text with source attribution. */
export function formatPestKnowledge(pests: PestDiseaseInfo[]): string {
  if (pests.length === 0)
    return "No specific pest/disease records matched from the reference set.";
  return pests
    .map(
      (p, i) =>
        `[${i + 1}] ${p.name} (${p.affectedCrops.join(", ")})\n` +
        `Symptoms: ${p.symptoms}\n` +
        `Prevention: ${p.prevention}\n` +
        `Treatment: ${p.treatment}\n` +
        `Source: ${p.source.name}`,
    )
    .join("\n\n");
}
