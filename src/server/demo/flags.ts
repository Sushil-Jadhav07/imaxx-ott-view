import { db } from "./store";
/** Optional PDF add-ons (section 13). All OFF by default. Enable with IMAXX_OPTIONAL_FEATURES=gift,watchParty */
export const OPTIONAL_FEATURES = [
  { id: "adTier", label: "Ad-supported free plan", dependsOn: "Ad server / SSAI provider, consent banner, ad-break cue points in the player" },
  { id: "gift", label: "Gift subscriptions", dependsOn: "Payment gateway with gifting, recipient claim email, fraud checks" },
  { id: "watchParty", label: "Watch party", dependsOn: "Realtime channel (WebSocket), synced playback clock, moderated chat" },
  { id: "tipping", label: "Creator tipping", dependsOn: "Payout rails, creator KYC, tax handling, refund policy" },
  { id: "ppv", label: "Pay-per-view events", dependsOn: "Ticketing, live DRM, concurrency capacity planning" },
  { id: "menuI18n", label: "Multi-language app menus", dependsOn: "Translation files and review. Separate from audio, subtitle and content-language filters" },
] as const;
export type FeatureId = (typeof OPTIONAL_FEATURES)[number]["id"];

export function enabledFeatures(): Record<FeatureId, boolean> {
  const on = new Set((process.env.IMAXX_OPTIONAL_FEATURES ?? "").split(",").map((s) => s.trim()).filter(Boolean));
  return Object.fromEntries(OPTIONAL_FEATURES.map((f) => [f.id, on.has(f.id)])) as Record<FeatureId, boolean>;
}

function hasTmdbTitles(): boolean {
  try { return !!db().prepare("SELECT 1 FROM docs WHERE coll = 'titles' AND json LIKE '%\"externalSource\":\"tmdb\"%' LIMIT 1").get(); } catch { return false; }
}

export function publicConfig() {
  return {
    optional: enabledFeatures(),
    optionalMeta: OPTIONAL_FEATURES,
    // A wa.me link is offered only when a real number is configured. Otherwise the button explains why it is unavailable.
    whatsappSupportNumber: (process.env.IMAXX_SUPPORT_WHATSAPP ?? "").replace(/\D/g, "") || undefined,
    // TMDB attribution is required whenever TMDB data is shown, so it also appears when titles were imported and no token is set now.
    tmdbEnabled: !!process.env.TMDB_READ_ACCESS_TOKEN || hasTmdbTitles(),
    demo: { otpTtlSec: Number(process.env.IMAXX_OTP_TTL_SEC ?? 300), tvCodeTtlSec: Number(process.env.IMAXX_TV_CODE_TTL_SEC ?? 120) },
  };
}
