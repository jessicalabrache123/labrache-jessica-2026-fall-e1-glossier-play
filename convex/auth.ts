import { convexAuth } from "@convex-dev/auth/server";
import { Anonymous } from "@convex-dev/auth/providers/Anonymous";

/**
 * Convex Auth (@convex-dev/auth 0.0.98) with anonymous sign-in only.
 *
 * Players start without an account: `auth:signIn` with provider "anonymous"
 * creates a `users` row (isAnonymous: true) and returns a signed access token
 * (JWT, 1 hour) plus a refresh token. The client refreshes with
 * `auth:signIn({ refreshToken })`. Sessions use the library defaults:
 * 30 days total and 30 days of inactivity.
 *
 * Signing keys live only in this deployment's environment variables
 * (JWT_PRIVATE_KEY, JWKS); they are never sent to the client.
 */
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [Anonymous],
});
