// Tells Convex to accept access tokens issued by Convex Auth on this deployment.
// CONVEX_SITE_URL is set automatically by Convex for each deployment.
export default {
  providers: [
    {
      domain: process.env.CONVEX_SITE_URL,
      applicationID: "convex",
    },
  ],
};
