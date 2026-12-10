import { httpRouter } from "convex/server";
import { auth } from "./auth";

const http = httpRouter();

// Serves the public signing keys (/.well-known/jwks.json and OpenID config)
// that Convex uses to verify Convex Auth access tokens.
auth.addHttpRoutes(http);

export default http;
