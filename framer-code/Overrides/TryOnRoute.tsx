/**
 * Hand-off of the selected product from Product Details to /makeup-try-on.
 *
 * The "Select for Try-On" button uses a native Framer link, so Framer resolves
 * and routes it correctly in Preview and on the published site. Just before
 * that navigation, the product identifier is stashed here; the Try-On page then
 * writes it into the URL as ?product=<identifier>. A fresh hand-off (the player
 * just clicked Select for Try-On) wins over a ?product= already in the address:
 * the editor Preview keeps one frame URL across pages, so an older ?product= can
 * still be there. Without a hand-off, ?product= is used as before (shared links,
 * invalid identifiers).
 */

export const PRODUCT_PARAM = "product"
const STORAGE_KEY = "glossier-play:try-on-product"
const MAX_AGE_MS = 30_000
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Returns a clean slug, or null when the value is missing or malformed. */
export function normalizeSlug(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") return null
    const value = raw.trim().toLowerCase()
    if (value.length === 0 || value.length > 120) return null
    return SLUG_PATTERN.test(value) ? value : null
}

interface Stash {
    slug: string
    at: number
}
let memoryStash: Stash | null = null

/** Called by the Select for Try-On button right before Framer navigates. */
export function stashTryOnProduct(slug: string) {
    const clean = normalizeSlug(slug)
    if (!clean) return
    memoryStash = { slug: clean, at: Date.now() }
    try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(memoryStash))
    } catch {
        // storage unavailable (private mode / sandboxed preview): the in-memory stash still covers client-side navigation
    }
}

function takeStash(): string | null {
    let entry: Stash | null = memoryStash
    memoryStash = null
    try {
        if (!entry) entry = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null")
        window.sessionStorage.removeItem(STORAGE_KEY)
    } catch {
        // ignore
    }
    if (!entry || typeof entry.at !== "number" || Date.now() - entry.at > MAX_AGE_MS) return null
    return normalizeSlug(entry.slug)
}

/**
 * The product requested on /makeup-try-on.
 * 1. a fresh hand-off from Select for Try-On, which is also written into the URL
 *    so the address shows /makeup-try-on?product=<identifier>
 * 2. otherwise ?product= in the URL (explicit; may be invalid -> null -> empty state)
 */
export function readRequestedSlug(): string | null {
    if (typeof window === "undefined") return null
    try {
        const params = new URLSearchParams(window.location.search)
        const handed = takeStash()
        if (!handed) return params.has(PRODUCT_PARAM) ? normalizeSlug(params.get(PRODUCT_PARAM)) : null
        params.set(PRODUCT_PARAM, handed)
        try {
            window.history.replaceState(window.history.state, "", `${window.location.pathname}?${params.toString()}${window.location.hash}`)
        } catch {
            // URL update is cosmetic; the slug is still returned
        }
        return handed
    } catch {
        return null
    }
}

/** Adds ?product=<slug> to a Framer-resolved href (keeps any hash). */
export function withProductParam(href: string, slug: string): string {
    const hashIndex = href.indexOf("#")
    const base = hashIndex === -1 ? href : href.slice(0, hashIndex)
    const hash = hashIndex === -1 ? "" : href.slice(hashIndex)
    const separator = base.includes("?") ? "&" : "?"
    return `${base}${separator}${PRODUCT_PARAM}=${encodeURIComponent(slug)}${hash}`
}
