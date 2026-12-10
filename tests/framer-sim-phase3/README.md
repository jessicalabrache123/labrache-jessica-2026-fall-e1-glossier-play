Phase 3 simulated-browser check against the **dev** deployment: rewards, refresh, new tab, lost replies, offline ordering, unlinked tabs, isolation.

`RewardSync.tsx` is a copy of Framer `Game/RewardSync.tsx` (branch convex-phase-1; Framer is the source of truth).
Build the Node copies (same seds as ../framer-sim-phase2/README.md, plus):

    cp ../framer-sim-phase2/StoreProgress.excerpt.ts ../framer-sim-phase2/ConvexConnection.tsx.ts ../framer-sim-phase2/ProgressSync.tsx.ts .
    sed -e 's/^import { useEffect, useSyncExternalStore } from "react"/const useSyncExternalStore = (s: any, g: any, _h?: any) => g(); const useEffect = (f: any) => f()/' -e 's#^import { RenderTarget } from "framer"#const RenderTarget: any = { current: () => "PREVIEW", canvas: "CANVAS", thumbnail: "THUMB", export: "EXPORT" }#' -e 's#from "./ConvexConnection.tsx"#from "./ConvexConnection.tsx.ts"#' -e 's#from "./ProgressSync.tsx"#from "./ProgressSync.tsx.ts"#' RewardSync.tsx > RewardSync.tsx.ts
    node --experimental-strip-types --no-warnings run.ts
