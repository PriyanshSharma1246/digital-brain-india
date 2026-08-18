/**
 * Yield Intelligence — a clear, honest estimate.
 *
 * There is NO validated ML yield model yet. This module provides a transparent
 * rule-based estimate using the crop's reference yield and simple adjustments
 * (soil match, water availability). It is explicitly labelled a "prediction"
 * and never presented as measured/validated data.
 */
import { getCrop } from "./crops";
import { isSoilSuitableForCrop } from "./soil";

export interface YieldEstimateInput {
  crop: string;
  /** Dominant soil type (optional). */
  soilType?: string;
  /** True when irrigation is not available. */
  waterLimited?: boolean;
}

export interface YieldEstimate {
  crop: string;
  /** Estimated tonnes per hectare — a rule-based estimate, NOT measured. */
  estimateTPerHa: number;
  /** Reference yield used as the starting point. */
  referenceTPerHa: number;
  /** Confidence is qualitative only. */
  confidence: "low" | "medium";
  /** Basis label. */
  basis: "prediction";
  /** Whether this is backed by a validated ML model (always false today). */
  isValidatedModel: false;
  disclaimer: string;
  rationale: string;
}

/**
 * Rule-based yield estimate. Clearly NOT a validated prediction.
 */
export function estimateYield(input: YieldEstimateInput): YieldEstimate | null {
  const crop = getCrop(input.crop);
  if (!crop) return null;

  let adjustment = 1;
  let soilNote = "";
  if (input.soilType) {
    if (isSoilSuitableForCrop(input.soilType, crop)) {
      adjustment *= 1.1;
      soilNote = `; well-suited to ${input.soilType} soil`;
    } else {
      adjustment *= 0.85;
      soilNote = `; ${input.soilType} soil is a weaker match`;
    }
  }
  let waterNote = "";
  if (input.waterLimited) {
    adjustment *= crop.waterNeed === "high" ? 0.7 : 0.9;
    waterNote =
      crop.waterNeed === "high"
        ? "; limited irrigation significantly reduces a high-water crop"
        : "; some reduction from limited irrigation";
  }

  const estimate = Math.round(crop.referenceYieldTPerHa * adjustment * 10) / 10;

  return {
    crop: crop.name,
    estimateTPerHa: estimate,
    referenceTPerHa: crop.referenceYieldTPerHa,
    confidence: "low",
    basis: "prediction",
    isValidatedModel: false,
    disclaimer:
      "This is a rule-based estimate for planning only. It is NOT a measured value and NOT from a validated yield-prediction model.",
    rationale: `Started from the reference yield of ${crop.referenceYieldTPerHa} t/ha for ${crop.name}${soilNote}${waterNote}.`,
  };
}
