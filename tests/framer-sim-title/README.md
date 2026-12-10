# Home / title screen Framer simulation

Verbatim copies of the Framer files on branch convex-phase-1: `TitleStatus.tsx` (Game/), `GameSettings.tsx` (Game/),
`PixelWindow.tsx`, `TitleMenu.tsx` (Components/), `TitleOverrides.tsx` (Overrides/); `PixelButton.patch.txt` and
`ConvexConnection.peek.txt` are what was added to Components/PixelButton.tsx and Game/ConvexConnection.tsx.
`run.ts` builds the Node copies (`*.tsx.ts`, imports replaced by shims; ConvexConnection = the Phase 7 copy + the peek
addition) and drives them against the Convex DEV deployment with throwaway anonymous identities.

    cd tests/framer-sim-title && node run.ts
