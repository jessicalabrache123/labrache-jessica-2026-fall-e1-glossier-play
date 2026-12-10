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

/**
 * The Customer Outcome rule (same as Framer Game/CustomerOutcome.tsx `evaluate`):
 * success when the product is in the scenario's product match AND the strongest
 * applied layer is at or below its Maximum Intensity. Finish and keywords are
 * informational on the page and don't affect the result.
 */
export function evaluateRecommendation(
  scenario: Pick<Doc<"catalogScenarios">, "matchProducts" | "maxIntensity">,
  product: string,
  peakIntensity: number,
): Result {
  return scenario.matchProducts.includes(product) && peakIntensity <= scenario.maxIntensity ? "success" : "failure";
}
