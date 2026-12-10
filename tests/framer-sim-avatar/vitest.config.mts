import { defineConfig } from "vitest/config"
import { fileURLToPath } from "node:url"

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
    root: here("./"),
    resolve: {
        alias: {
            "framer-motion": here("./shims/framer-motion.tsx"),
            framer: here("./shims/framer.ts"),
        },
    },
    test: {
        environment: "jsdom",
        include: ["test/**/*.test.{ts,tsx}"],
    },
})
