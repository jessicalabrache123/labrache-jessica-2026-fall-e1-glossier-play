Phase 4 simulated-browser check against the **dev** deployment: purchases, double click, lost reply + retry after refresh, new tab, offline, old local purchases ignored, Garden inventory bridge, isolation.

`RewardSync.tsx` is a copy of Framer `Game/RewardSync.tsx` (branch convex-phase-1; Framer is the source of truth).
`StoreProgress.excerpt.ts` is the Phase 2 excerpt plus the verbatim Phase 4 saved-inventory bridge from Framer `Game/StoreProgress.tsx`.
Build the Node copies (ConvexConnection / ProgressSync as in ../framer-sim-phase2/README.md), then:

    sed -e 's/^import { useEffect, useSyncExternalStore } from "react"/const useSyncExternalStore = (s: any, g: any, _h?: any) => g(); const useEffect = (f: any) => f()/' -e 's#^import { RenderTarget } from "framer"#const RenderTarget: any = { current: () => "PREVIEW", canvas: "CANVAS", thumbnail: "THUMB", export: "EXPORT" }#' -e 's#from "./ConvexConnection.tsx"#from "./ConvexConnection.tsx.ts"#' -e 's#from "./ProgressSync.tsx"#from "./ProgressSync.tsx.ts"#' RewardSync.tsx > RewardSync.tsx.ts
    node --experimental-strip-types --no-warnings run.ts

Each run creates new anonymous players on dev.
