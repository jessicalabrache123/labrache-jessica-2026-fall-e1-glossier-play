import { isSlug } from "./players";
import type { QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

/** One Customer Scenarios CMS item as exported for the trusted catalog. */
export interface ScenarioInput {
  slug: string;
  name: string;
  customer: string;
  reward: number;
  maxIntensity: number;
  /** Customer Scenarios "Minimum Intensity" (optional while older catalogs are migrated). */
  minIntensity?: number;
  matchProducts: string[];
}

export const MAX_CATALOG_SCENARIOS = 200;
const MAX_MATCH_PRODUCTS = 50;

/**
 * Validates one scenario. Mirrors what the Framer pages accept: a whole-number
 * Reward of 1-100000 and a Maximum Intensity of 1-100 (Framer shows a blank Number
 * field as 0, so 0 means "not set" and is rejected rather than imported).
 * Returns a list of problems; empty when valid.
 */
export function scenarioProblems(s: ScenarioInput): string[] {
  const problems: string[] = [];
  const at = `scenario "${s.slug}"`;
  if (!isSlug(s.slug)) problems.push(`${at}: invalid Scenario Identifier`);
  if (s.name.trim().length === 0 || s.name.length > 200) problems.push(`${at}: invalid Scenario name`);
  if (!isSlug(s.customer)) problems.push(`${at}: invalid Customer Identifier`);
  if (!Number.isInteger(s.reward) || s.reward < 1 || s.reward > 100000) problems.push(`${at}: Reward must be a whole number from 1 to 100000`);
  if (!Number.isFinite(s.maxIntensity) || s.maxIntensity < 1 || s.maxIntensity > 100) problems.push(`${at}: Maximum Intensity must be 1-100`);
  if (s.minIntensity !== undefined) {
    if (!Number.isInteger(s.minIntensity) || s.minIntensity < 0 || s.minIntensity > 100) problems.push(`${at}: Minimum Intensity must be a whole number from 0 to 100`);
    else if (s.minIntensity > s.maxIntensity) problems.push(`${at}: Minimum Intensity must not be above Maximum Intensity`);
  }
  if (s.matchProducts.length === 0) problems.push(`${at}: product match is empty`);
  if (s.matchProducts.length > MAX_MATCH_PRODUCTS) problems.push(`${at}: too many matching products`);
  for (const p of s.matchProducts) if (!isSlug(p)) problems.push(`${at}: invalid Product Identifier "${p}"`);
  if (new Set(s.matchProducts).size !== s.matchProducts.length) problems.push(`${at}: duplicate product in product match`);
  return problems;
}

export async function scenarioBySlug(ctx: QueryCtx, slug: string): Promise<Doc<"catalogScenarios"> | null> {
  return await ctx.db
    .query("catalogScenarios")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

export type Result = "success" | "failure";

/** Why a recommendation was declined. Checked in this order; the first that applies wins. */
export type RejectionReason = "wrong_product" | "too_intense" | "too_subtle";

export interface Evaluation {
  result: Result;
  /** null when accepted. */
  reason: RejectionReason | null;
}

/**
 * The Customer Outcome rule (strongest-layer rule). `peakIntensity` is the
 * strongest applied layer (0-100). Checked in order, boundaries inclusive:
 *   1. wrong_product - the product isn't in the scenario's product match
 *   2. too_intense   - strongest layer above Maximum Intensity
 *   3. too_subtle    - strongest layer below Minimum Intensity
 * Otherwise the look is accepted. A scenario without a Minimum Intensity (older
 * catalog rows) has no lower bound. Finish and keywords don't affect the result.
 */
export function evaluateRecommendation(
  scenario: Pick<Doc<"catalogScenarios">, "matchProducts" | "maxIntensity" | "minIntensity">,
  product: string,
  peakIntensity: number,
): Evaluation {
  if (!scenario.matchProducts.includes(product)) return { result: "failure", reason: "wrong_product" };
  if (peakIntensity > scenario.maxIntensity) return { result: "failure", reason: "too_intense" };
  if (scenario.minIntensity !== undefined && peakIntensity < scenario.minIntensity) return { result: "failure", reason: "too_subtle" };
  return { result: "success", reason: null };
}
