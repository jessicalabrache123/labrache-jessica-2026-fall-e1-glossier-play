# Phase 7 Framer simulation (Pigment Bench)

`Formulation.tsx` and `RewardSync.tsx` are verbatim copies of the Framer files `Game/Formulation.tsx` and
`Game/RewardSync.tsx` (branch convex-phase-1; SHA-256 prefixes 70a13bfc3d41194c and c8ff5cc3b336c91e). The `.tsx.ts`
files are the same with their import lines replaced by Node shims. Uses development test coins for a third seed,
so it needs DEV_TEST_TOOLS=enabled on the dev deployment.

    cd tests/framer-sim-phase7 && node run.ts
