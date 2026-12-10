Simulated-browser check of the Framer connection module against the **dev** deployment.

ConvexConnection.framer.tsx is a copy of Framer's `Game/ConvexConnection.tsx` (branch convex-phase-1).
The Framer copy is the source of truth.

    sed -e 's/^import { useSyncExternalStore } from "react"/const useSyncExternalStore = (s: any, g: any, _h?: any) => g()/' ConvexConnection.framer.tsx > conn.ts
    node --experimental-strip-types --no-warnings run.ts
