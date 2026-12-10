Phase 2 simulated-browser check against the **dev** deployment (tabs, reloads, offline, isolation, unmigrated local progress).

The `.tsx` files are copies of the Framer files on branch convex-phase-1; Framer is the source of truth.
`StoreProgress.excerpt.ts` is a verbatim excerpt of Framer's `Game/StoreProgress.tsx` tutorial/request code.

    sed -e 's/^import { useSyncExternalStore } from "react"/const useSyncExternalStore = (s: any, g: any, _h?: any) => g()/' ../framer-sim/ConvexConnection.framer.tsx > ConvexConnection.tsx.ts
    sed -e 's/^import { useSyncExternalStore } from "react"/const useSyncExternalStore = (s: any, g: any, _h?: any) => g()/' -e 's#^import { RenderTarget } from "framer"#const RenderTarget: any = { current: () => "PREVIEW", canvas: "CANVAS", thumbnail: "THUMB", export: "EXPORT" }#' -e 's#from "./ConvexConnection.tsx"#from "./ConvexConnection.tsx.ts"#' ProgressSync.tsx > ProgressSync.tsx.ts
    node --experimental-strip-types --no-warnings run.ts
