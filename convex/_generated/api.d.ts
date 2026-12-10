/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as catalog from "../catalog.js";
import type * as devTools from "../devTools.js";
import type * as formulation from "../formulation.js";
import type * as garden from "../garden.js";
import type * as http from "../http.js";
import type * as model_catalog from "../model/catalog.js";
import type * as model_devTools from "../model/devTools.js";
import type * as model_formulation from "../model/formulation.js";
import type * as model_garden from "../model/garden.js";
import type * as model_players from "../model/players.js";
import type * as model_shop from "../model/shop.js";
import type * as model_wallet from "../model/wallet.js";
import type * as players from "../players.js";
import type * as profile from "../profile.js";
import type * as progress from "../progress.js";
import type * as recommendations from "../recommendations.js";
import type * as shop from "../shop.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  catalog: typeof catalog;
  devTools: typeof devTools;
  formulation: typeof formulation;
  garden: typeof garden;
  http: typeof http;
  "model/catalog": typeof model_catalog;
  "model/devTools": typeof model_devTools;
  "model/formulation": typeof model_formulation;
  "model/garden": typeof model_garden;
  "model/players": typeof model_players;
  "model/shop": typeof model_shop;
  "model/wallet": typeof model_wallet;
  players: typeof players;
  profile: typeof profile;
  progress: typeof progress;
  recommendations: typeof recommendations;
  shop: typeof shop;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
