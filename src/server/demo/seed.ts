/** Seed fixtures. Everything here is fictional or generated. Run `npm run reset` to restore it. */
import type {
  ArtStyle, Banner, Checkout, Coupon, Creator, Device, Episode, Entitlement, HomeConfig, HomeRow, LedgerEntry, LiveEvent, MediaAsset, Notification, PlaybackSession,
  Plan, Profile, Progress, Referral, Reel, Report, Review, SubtitleTrack, Subscription, Ticket, Title, Transaction, User, RewardConfig, ReferralConfig,
} from "../../contracts";
import { artUrl } from "./art";
import { registerSeeder, store } from "./store";
import { daysAgo, daysFromNow, dayKey, hash, hoursFromNow } from "./util";

const PW = "demo1234";

/* ───────────── media ───────────── */
const mediaAsset = (id: string, name: string, clip: "a" | "b"): MediaAsset => ({
  id, name, kind: "video", source: "sample", durationSec: 24, aspectRatio: "16:9", createdAt: daysAgo(40), uploadedBy: "seed",
  renditions: [
    { label: "360p", height: 360, url: `/demo-assets/media/clip-${clip}-360.mp4`, bytes: 985057 },
    { label: "480p", height: 480, url: `/demo-assets/media/clip-${clip}-480.mp4`, bytes: 1706661 },
    { label: "720p", height: 720, url: `/demo-assets/media/clip-${clip}-720.mp4`, bytes: 2954675 },
  ],
  audioTracks: [{ id: "en", label: "English (stereo)", lang: "en" }],
  validation: { status: "valid", messages: ["H.264/AAC MP4", "16:9, 24 s", "Original generated sample, free to use in this demo"] },
  transcoding: { status: "ready", note: "Pre-built 360p/480p/720p renditions. Cloud transcoding is simulated for uploads." },
});
const cues = (lines: string[]) => lines.map((text, i) => ({ start: [1, 5, 10, 15.5, 21][i], end: [4.5, 9, 14.5, 20, 23.5][i], text }));
const EN = ["This is a generated demo clip.", "IMAXX TV plays it for every title in the prototype.", "Captions, resume and quality switching are all real.", "Only the catalogue and the payments are simulated.", "Thanks for watching."];
const HI = ["यह एक डेमो क्लिप है।", "प्रोटोटाइप में हर टाइटल यही क्लिप चलाता है।", "कैप्शन, रिज्यूम और क्वालिटी बदलना असली हैं।", "सिर्फ़ कैटलॉग और भुगतान नकली हैं।", "देखने के लिए धन्यवाद।"];

/* ───────────── titles ───────────── */
const FIRST = ["Aarav", "Meera", "Kabir", "Ishita", "Rohan", "Anaya", "Vikram", "Tara", "Dev", "Nisha", "Arjun", "Leela", "Sameer", "Zoya", "Kiran", "Rhea"];
const LAST = ["Rao", "Sethi", "Menon", "Bose", "Kulkarni", "Iyer", "Chopra", "Nair", "Das", "Pillai"];
const castFor = (i: number) => [0, 1, 2, 3].map((k) => ({ name: `${FIRST[(i * 3 + k * 5) % 16]} ${LAST[(i + k * 3) % 10]}`, role: k === 0 ? "Lead" : k === 1 ? "Lead" : "Supporting" }));

type TitleSeed = Partial<Title> & Pick<Title, "id" | "name" | "type" | "genres" | "language" | "ageRating" | "artStyle" | "artHue">;
const mkTitle = (t: TitleSeed, i: number): Title => ({
  tagline: "", synopsis: "A story told on the IMAXX screen.", year: 2025, runtimeMin: 110, audioLanguages: [t.language], subtitleLanguages: ["English", "Hindi"],
  cast: castFor(i), director: `${FIRST[(i + 4) % 16]} ${LAST[(i + 2) % 10]}`, kids: false, access: "subscription", rentHours: 48, downloadable: i % 3 !== 1, status: "published",
  comingSoon: false, poster: artUrl("poster", t.name, t.artHue, t.artStyle), backdrop: artUrl("backdrop", t.name, t.artHue, t.artStyle),
  mediaId: i % 2 === 0 ? "media-a" : "media-b", trailerMediaId: "media-a", introStartSec: 2, introEndSec: 6, aspectRatios: ["16:9"], audioTypes: ["Stereo"], tags: [],
  popularity: 50 + ((i * 37) % 50), createdAt: daysAgo(60 - i), updatedAt: daysAgo(10), ...t,
});

const TITLES: TitleSeed[] = [
  { id: "the-last-monsoon", name: "The Last Monsoon", type: "movie", genres: ["Drama", "Thriller"], language: "Hindi", ageRating: 13, artStyle: "rain", artHue: 205, year: 2025, runtimeMin: 128, featured: true, top10Rank: 1, popularity: 99,
    tagline: "Some storms are worth waiting for.", synopsis: "When the rains fail for the third year, a river-town ferryman finds a sealed letter that points to the dam everyone swore was safe. Before the last monsoon breaks, he must decide who deserves the truth.", audioLanguages: ["Hindi", "English"], aspectRatios: ["16:9", "2.39:1"], audioTypes: ["Stereo", "5.1"] },
  { id: "neon-district", name: "Neon District", type: "movie", genres: ["Sci-Fi", "Action"], language: "English", ageRating: 16, artStyle: "city", artHue: 285, year: 2025, runtimeMin: 117, top10Rank: 2, popularity: 96,
    tagline: "The city never sleeps. Neither does she.", synopsis: "A courier in a rain-lit megacity carries a memory chip that three corporations want erased." },
  { id: "midnight-raga", name: "Midnight Raga", type: "movie", genres: ["Music", "Drama"], language: "Hindi", ageRating: 7, artStyle: "noir", artHue: 28, year: 2024, runtimeMin: 134, top10Rank: 3, popularity: 90, tagline: "One note can change a life.", synopsis: "An ageing sitarist and a street singer make an album in one night." },
  { id: "saffron-skies", name: "Saffron Skies", type: "movie", genres: ["Romance"], language: "Hindi", ageRating: 7, artStyle: "desert", artHue: 24, year: 2024, runtimeMin: 122, access: "free", popularity: 80, tagline: "Love, one sunset at a time.", synopsis: "Two kite-makers from rival lanes of Jaipur share one monsoon of letters." },
  { id: "iron-harbor", name: "Iron Harbor", type: "movie", genres: ["Action", "Thriller"], language: "English", ageRating: 16, artStyle: "sea", artHue: 195, year: 2026, runtimeMin: 112, access: "rent_buy", rentPrice: 79, buyPrice: 299, top10Rank: 4, popularity: 88, tagline: "Rent it this weekend.", synopsis: "A port inspector discovers one container that should not exist." },
  { id: "paper-lantern", name: "The Paper Lantern", type: "movie", genres: ["Animation", "Family"], language: "English", ageRating: 0, artStyle: "kids", artHue: 45, kids: true, year: 2024, runtimeMin: 88, access: "free", popularity: 78, tagline: "A small light, a long night.", synopsis: "A lantern-maker's daughter follows a floating light across a sleeping city." },
  { id: "ghost-of-jaipur", name: "Ghost of Jaipur", type: "movie", genres: ["Horror"], language: "Hindi", ageRating: 18, artStyle: "noir", artHue: 350, year: 2025, runtimeMin: 104, top10Rank: 7, popularity: 84, tagline: "Not every haveli is empty.", synopsis: "A heritage hotel opens its east wing for the first time in sixty years." },
  { id: "tigers-tale", name: "Tiger's Tale", type: "movie", genres: ["Animation", "Family"], language: "Hindi", ageRating: 0, artStyle: "kids", artHue: 30, kids: true, year: 2023, runtimeMin: 82, access: "free", popularity: 72, tagline: "Brave starts small.", synopsis: "A young tiger afraid of the dark learns the forest is full of friendly lights." },
  { id: "kasturi", name: "Kasturi", type: "movie", genres: ["Drama"], language: "Marathi", ageRating: 7, artStyle: "desert", artHue: 340, year: 2022, runtimeMin: 126, popularity: 66, tagline: "The scent of a life.", synopsis: "A perfumer in Pune rebuilds her family's attar shop one fragrance at a time." },
  { id: "desert-run", name: "Desert Run", type: "movie", genres: ["Action"], language: "Telugu", ageRating: 13, artStyle: "desert", artHue: 36, year: 2026, runtimeMin: 119, access: "rent_buy", rentPrice: 59, buyPrice: 249, top10Rank: 6, popularity: 86, tagline: "Three days. One jeep.", synopsis: "A rally driver must cross the Thar before the border closes." },
  { id: "quiet-hours", name: "Quiet Hours", type: "movie", genres: ["Drama"], language: "Bengali", ageRating: 13, artStyle: "noir", artHue: 215, year: 2023, runtimeMin: 109, popularity: 60, tagline: "What the night remembers.", synopsis: "A night-shift radio host in Kolkata starts to receive calls from the past." },
  { id: "last-train-to-pune", name: "Last Train to Pune", type: "movie", genres: ["Thriller"], language: "Marathi", ageRating: 16, artStyle: "city", artHue: 255, year: 2025, runtimeMin: 101, top10Rank: 9, popularity: 82, tagline: "No stops. No exits.", synopsis: "Seven strangers, one compartment, one missing briefcase." },
  { id: "orbit-kids", name: "Orbit Kids", type: "movie", genres: ["Animation", "Sci-Fi", "Family"], language: "English", ageRating: 0, artStyle: "kids", artHue: 200, kids: true, year: 2025, runtimeMin: 92, popularity: 70, tagline: "Space is for everyone.", synopsis: "Four classmates build a rocket out of a school bus." },
  { id: "laugh-track", name: "Laugh Track", type: "movie", genres: ["Comedy"], language: "Hindi", ageRating: 13, artStyle: "abstract", artHue: 50, year: 2024, runtimeMin: 115, top10Rank: 10, popularity: 76, tagline: "Timing is everything.", synopsis: "A struggling stand-up gets one night on a stage that is actually a wedding." },
  { id: "thunder-road", name: "Thunder Road", type: "movie", genres: ["Action", "Drama"], language: "Tamil", ageRating: 16, artStyle: "rain", artHue: 190, year: 2025, runtimeMin: 138, top10Rank: 5, popularity: 91, tagline: "The road remembers.", synopsis: "A retired truck driver takes one last haul through a cyclone." },
  { id: "blue-vermilion", name: "Blue Vermilion", type: "movie", genres: ["Romance", "Music"], language: "Telugu", ageRating: 13, artStyle: "sea", artHue: 230, year: 2024, runtimeMin: 125, access: "free", popularity: 68, tagline: "Colour outlasts everything.", synopsis: "A painter and a playback singer meet at a lighthouse." },
  { id: "dark-water", name: "Dark Water", type: "series", genres: ["Thriller", "Crime"], language: "English", ageRating: 16, artStyle: "sea", artHue: 205, year: 2025, runtimeMin: 48, top10Rank: 8, popularity: 94, tagline: "The harbour keeps its secrets.", synopsis: "A marine detective pulls a body from a harbour that was drained a decade ago." },
  { id: "campus-code", name: "Campus Code", type: "series", genres: ["Drama", "Comedy"], language: "Hindi", ageRating: 13, artStyle: "abstract", artHue: 160, year: 2025, runtimeMin: 32, popularity: 79, tagline: "Debug your life.", synopsis: "Five roommates at an engineering college build an app that goes viral for the wrong reasons." },
  { id: "little-explorers", name: "Little Explorers", type: "series", genres: ["Animation", "Family"], language: "English", ageRating: 0, artStyle: "kids", artHue: 120, kids: true, year: 2025, runtimeMin: 22, popularity: 74, tagline: "Every puddle is an ocean.", synopsis: "Two siblings and their robot dog map the neighbourhood, one adventure at a time." },
  { id: "spice-route", name: "The Spice Route", type: "series", genres: ["Documentary"], language: "English", ageRating: 7, artStyle: "desert", artHue: 18, year: 2024, runtimeMin: 44, popularity: 63, tagline: "Follow the flavour.", synopsis: "A chef travels Kerala to Kutch tracing how a pinch of pepper built an empire." },
  { id: "kaveri-files", name: "Kaveri Files", type: "series", genres: ["Crime", "Drama"], language: "Tamil", ageRating: 16, artStyle: "rain", artHue: 175, year: 2026, runtimeMin: 46, popularity: 83, tagline: "The river saw everything.", synopsis: "A district collector reopens a case the river washed away." },
  { id: "sundown-protocol", name: "Sundown Protocol", type: "movie", genres: ["Sci-Fi", "Thriller"], language: "English", ageRating: 16, artStyle: "city", artHue: 300, comingSoon: true, releaseDate: daysFromNow(21), popularity: 70, tagline: "Coming this winter.", synopsis: "A satellite goes dark over Mumbai and one engineer knows why." },
  { id: "glass-raga", name: "The Glass Raga", type: "movie", genres: ["Music", "Drama"], language: "Hindi", ageRating: 7, artStyle: "noir", artHue: 40, comingSoon: true, releaseDate: daysFromNow(45), popularity: 65, tagline: "Fragile. Beautiful.", synopsis: "A glass-armonica player tours a country that has forgotten how to listen." },
  { id: "wedding-weather", name: "Wedding Weather", type: "series", genres: ["Comedy", "Romance"], language: "Hindi", ageRating: 7, artStyle: "abstract", artHue: 330, comingSoon: true, releaseDate: daysFromNow(70), popularity: 72, tagline: "Four weddings. One forecast.", synopsis: "A wedding planner survives one brutal season." },
  { id: "harbor-lights", name: "Harbor Lights", type: "movie", genres: ["Drama"], language: "English", ageRating: 13, artStyle: "sea", artHue: 210, status: "draft", popularity: 0, tagline: "Draft in progress.", synopsis: "Draft title waiting for media and a publish date." },
  { id: "rooftop-stories", name: "Rooftop Stories", type: "movie", genres: ["Drama", "Comedy"], language: "Hindi", ageRating: 13, artStyle: "city", artHue: 20, status: "submitted", creatorId: "creator-2", popularity: 0, tagline: "Submitted by a creator for review.", synopsis: "Short films shot on the rooftops of old Delhi, submitted for moderation." },
  { id: "winter-cut", name: "The Winter Cut", type: "movie", genres: ["Thriller"], language: "English", ageRating: 16, artStyle: "noir", artHue: 200, status: "scheduled", publishAt: daysFromNow(2), popularity: 0, tagline: "Scheduled to publish in two days.", synopsis: "A film editor finds one extra frame in every reel." },
  { id: "old-gold", name: "Old Gold", type: "movie", genres: ["Drama"], language: "Hindi", ageRating: 7, artStyle: "desert", artHue: 45, status: "unpublished", popularity: 20, tagline: "Withdrawn from the catalogue.", synopsis: "Unpublished title kept for admin demos." },
  { id: "kaveri-short", name: "River Letters", type: "movie", genres: ["Documentary"], language: "Tamil", ageRating: 0, artStyle: "rain", artHue: 190, creatorId: "creator-1", access: "free", status: "published", popularity: 40, tagline: "A creator original.", synopsis: "A short documentary on river postmen, made by Studio Kaveri.", runtimeMin: 24 },
];

const SERIES_EPS: Record<string, { seasons: number[]; names: string[] }> = {
  "dark-water": { seasons: [4, 3], names: ["The Drain", "Low Tide", "Salt", "Undertow", "Wreckage", "The Pier", "Dead Calm"] },
  "campus-code": { seasons: [5], names: ["Hello, World", "Merge Conflict", "Null Pointer", "Deploy Friday", "Rollback"] },
  "little-explorers": { seasons: [4], names: ["The Puddle Sea", "Robot Dog Rescue", "Moon on the Roof", "The Great Map"] },
  "spice-route": { seasons: [4], names: ["Pepper", "Cardamom", "Saffron", "Salt of Kutch"] },
  "kaveri-files": { seasons: [3], names: ["Silt", "Delta", "The Collector"] },
  "wedding-weather": { seasons: [1], names: ["Pilot"] },
};

const CREATORS: Creator[] = [
  { id: "creator-1", name: "Studio Kaveri", status: "approved", bio: "Documentary shorts from the Kaveri basin.", joinedAt: daysAgo(50), color: "#3CC7FF" },
  { id: "creator-2", name: "Rooftop Films", status: "approved", bio: "Street-level comedies from old Delhi.", joinedAt: daysAgo(30), color: "#FFB33C" },
  { id: "creator-3", name: "Pending Pixels", status: "pending", bio: "Animation collective applying for creator access.", joinedAt: daysAgo(3), color: "#B28CFF" },
];

/* ───────────── plans, coupons, config ───────────── */
const plan = (tier: 1 | 2, period: Plan["period"], price: number, extra: Partial<Plan> = {}): Plan => ({
  id: `${tier === 1 ? "basic" : "premium"}-${period}`, name: tier === 1 ? "Basic" : "Premium", period, price, introCycles: 0, trialDays: 0,
  screens: tier === 1 ? 1 : 4, devices: tier === 1 ? 2 : 6, maxQuality: tier === 1 ? "480p" : "1080p", downloads: tier === 2, tier, active: true,
  features: tier === 1 ? ["1 screen at a time", "Up to 480p", "2 registered devices"] : ["4 screens at a time", "Up to 1080p when available", "Offline downloads", "6 registered devices"], ...extra,
});
const PLANS: Plan[] = [
  plan(1, "monthly", 149, { introPrice: 49, introCycles: 1 }), plan(1, "quarterly", 399), plan(1, "yearly", 1299),
  plan(2, "monthly", 299, { trialDays: 7 }), plan(2, "quarterly", 799), plan(2, "yearly", 2499, { introPrice: 1999, introCycles: 1 }),
];
const COUPONS: Coupon[] = [
  { code: "WELCOME20", kind: "percent", value: 20, appliesTo: "plan", maxUses: 1000, uses: 14, active: true, description: "20% off any plan", usedBy: [] },
  { code: "RENT50", kind: "flat", value: 50, appliesTo: "rent", maxUses: 500, uses: 8, active: true, description: "₹50 off a rental", usedBy: [] },
  { code: "IMAXX10", kind: "percent", value: 10, appliesTo: "all", maxUses: 5000, uses: 120, active: true, description: "10% off anything", usedBy: [] },
  { code: "OLDSALE", kind: "percent", value: 30, appliesTo: "all", maxUses: 100, uses: 100, expiresAt: daysAgo(10), active: true, description: "Expired demo coupon", usedBy: [] },
];
const REWARD_CONFIG: RewardConfig = {
  signup: 50, checkin: 5, watchPer30Min: 10, profileComplete: 25, streak7Bonus: 40, dailyCap: 60, expiryDays: 90, coinValueInr: 0.5,
  redemptions: [
    { id: "r-coupon", label: "₹50 off coupon", cost: 100, kind: "coupon", value: 50, description: "Single-use coupon for a rental or a plan" },
    { id: "r-rental", label: "Free 48-hour rental", cost: 160, kind: "rental", value: 48, description: "Redeem on Iron Harbor, rented titles only" },
    { id: "r-premium", label: "7 days of premium", cost: 300, kind: "premium_days", value: 7, description: "Extend the current plan by 7 days" },
  ],
};
const REFERRAL_CONFIG: ReferralConfig = { qualifyOn: "verified", referrerCoins: 100, inviteeCoins: 50, milestones: [{ count: 3, bonus: 150 }, { count: 5, bonus: 300 }, { count: 10, bonus: 750 }] };

/* ───────────── seed ───────────── */
function seed() {
  const put = store.put.bind(store);
  // media + subtitles
  put("media", mediaAsset("media-a", "Sample clip A", "a"));
  put("media", mediaAsset("media-b", "Sample clip B", "b"));
  for (const m of ["media-a", "media-b"]) {
    const subs: SubtitleTrack[] = [
      { id: `${m}-en`, mediaId: m, lang: "English", label: "English", cues: cues(EN), status: "approved", ai: false },
      { id: `${m}-hi`, mediaId: m, lang: "Hindi", label: "हिन्दी (Hindi)", cues: cues(HI), status: "approved", ai: false },
    ];
    subs.forEach((s) => put("subtitles", s));
  }
  // titles + episodes
  TITLES.forEach((t, i) => put("titles", mkTitle(t, i)));
  for (const [titleId, cfg] of Object.entries(SERIES_EPS)) {
    let n = 0;
    cfg.seasons.forEach((count, si) => {
      for (let e = 1; e <= count; e++) {
        const name = cfg.names[n % cfg.names.length]; n++;
        const ep: Episode = { id: `${titleId}-s${si + 1}e${e}`, titleId, season: si + 1, number: e, name, synopsis: `Season ${si + 1}, episode ${e}. ${name}.`, durationMin: 30 + ((n * 7) % 20),
          mediaId: n % 2 ? "media-a" : "media-b", introStartSec: 2, introEndSec: 6, status: "published" };
        put("episodes", ep);
      }
    });
  }
  CREATORS.forEach((c) => put("creators", c));
  PLANS.forEach((p) => put("plans", p));
  COUPONS.forEach((c) => put("coupons", c));
  put("settings", { id: "rewardConfig", ...REWARD_CONFIG });
  put("settings", { id: "referralConfig", ...REFERRAL_CONFIG });

  // home config + banners
  const rows: HomeRow[] = [
    { id: "row-continue", kind: "continue", title: "Continue watching", order: 1, visible: true },
    { id: "row-reco", kind: "recommended", title: "Recommended for you", order: 2, visible: true },
    { id: "row-trending", kind: "trending", title: "Trending now", order: 3, visible: true },
    { id: "row-promo", kind: "banner", title: "Promo", order: 4, visible: true },
    { id: "row-new", kind: "new", title: "New releases", order: 5, visible: true },
    { id: "row-top10", kind: "top10", title: "Top 10 in India today", order: 6, visible: true },
    { id: "row-upcoming", kind: "upcoming", title: "Coming soon", order: 7, visible: true },
    { id: "row-thriller", kind: "category", title: "Edge-of-seat thrillers", genre: "Thriller", order: 8, visible: true },
    { id: "row-family", kind: "category", title: "Family night", genre: "Family", order: 9, visible: true },
    { id: "row-drama", kind: "category", title: "Powerful dramas", genre: "Drama", order: 10, visible: true },
    { id: "row-comedy", kind: "category", title: "Laugh out loud", genre: "Comedy", order: 11, visible: true },
  ];
  const home: HomeConfig & { id: string } = { id: "homeConfig", discover: { featureTitleId: "neon-district", featureLabel: "Featured premiere", shortcuts: [
    { kind: "new", label: "New Releases", sub: "Fresh this week" }, { kind: "top10", label: "Top 10", sub: "What India is watching" }] }, rows };
  put("settings", home);
  const banners: Banner[] = [
    { id: "ban-1", kind: "hero", titleId: "the-last-monsoon", headline: "The Last Monsoon", subtitle: "Some storms are worth waiting for.", ctaLabel: "Play", ctaHref: "/title/the-last-monsoon", image: artUrl("hero", "The Last Monsoon", 205, "rain"), artHue: 205, artStyle: "rain", order: 1, active: true },
    { id: "ban-2", kind: "hero", titleId: "dark-water", headline: "Dark Water", subtitle: "The harbour keeps its secrets. A new series.", ctaLabel: "Watch now", ctaHref: "/title/dark-water", image: artUrl("hero", "Dark Water", 205, "sea"), artHue: 205, artStyle: "sea", order: 2, active: true },
    { id: "ban-3", kind: "hero", titleId: "thunder-road", headline: "Thunder Road", subtitle: "The road remembers.", ctaLabel: "Watch now", ctaHref: "/title/thunder-road", image: artUrl("hero", "Thunder Road", 190, "rain"), artHue: 190, artStyle: "rain", order: 3, active: true },
    { id: "ban-4", kind: "promo", headline: "Invite a friend, earn coins", subtitle: "You both get coins when they verify their account.", ctaLabel: "Get my link", ctaHref: "/account/referrals", image: artUrl("hero", "Refer", 40, "abstract"), artHue: 40, artStyle: "abstract", order: 4, active: true },
  ];
  banners.forEach((b) => put("banners", b));

  // reels, live
  const reelTitles = ["neon-district", "the-last-monsoon", "midnight-raga", "iron-harbor", "ghost-of-jaipur", "tigers-tale"];
  reelTitles.forEach((tid, i) => {
    const t = TITLES.find((x) => x.id === tid)!;
    const r: Reel = { id: `reel-${i + 1}`, titleId: tid, caption: [`${t.name}: the scene everyone is replaying`, "Thirty seconds that set the tone", "Behind the sound", "The stunt that nearly didn't happen", "Do not watch alone", "Bedtime favourite"][i], creatorId: i === 3 ? "creator-2" : undefined,
      mediaUrl: "/demo-assets/media/reel-v.mp4", poster: artUrl("poster", t.name, t.artHue, t.artStyle), likes: 120 + i * 83, status: "published", hue: t.artHue as number };
    put("reels", r);
  });
  const live: LiveEvent[] = [
    { id: "live-1", title: "Studio Kaveri: River Letters, behind the scenes", description: "Creator Q&A from the edit suite.", creatorId: "creator-1", status: "live", scheduledAt: hoursFromNow(-1), startedAt: hoursFromNow(-0.5), poster: artUrl("backdrop", "River Letters", 190, "rain"), mediaId: "media-b", peakViewers: 412, ageRating: 0 },
    { id: "live-2", title: "Rooftop Films: Writers' room open mic", description: "A scheduled stream.", creatorId: "creator-2", status: "scheduled", scheduledAt: hoursFromNow(26), poster: artUrl("backdrop", "Rooftop", 20, "city"), mediaId: "media-a", peakViewers: 0, ageRating: 13 },
    { id: "live-3", title: "Sunday Sitar Session", description: "Offline right now. Check back soon.", creatorId: "creator-1", status: "offline", scheduledAt: hoursFromNow(-6), poster: artUrl("backdrop", "Sitar", 28, "noir"), mediaId: "media-a", peakViewers: 0, ageRating: 0 },
    { id: "live-4", title: "Premiere night recap", description: "Ended stream.", creatorId: "creator-2", status: "ended", scheduledAt: daysAgo(2), startedAt: daysAgo(2), endedAt: daysAgo(2), poster: artUrl("backdrop", "Premiere", 285, "city"), mediaId: "media-b", peakViewers: 980, ageRating: 13 },
  ];
  live.forEach((l) => put("live", l));

  seedPeople();
  seedSupportAndModeration();
}

function mkUser(id: string, email: string, name: string, extra: Partial<User> = {}): User {
  return { id, email, name, status: "active", verified: true, language: "English", referralCode: name.replace(/\W/g, "").slice(0, 5).toUpperCase() + "100",
    notifications: { email: true, push: true, whatsapp: false, releases: true, renewals: true }, downloads: { quality: "480p", wifiOnly: true }, dataSaver: false,
    purchasePinRequired: false, createdAt: daysAgo(60), demo: false, ...extra };
}
const mkProfile = (id: string, userId: string, name: string, color: string, extra: Partial<Profile> = {}): Profile => ({
  id, userId, name, color, kids: false, maxAge: 18, pinLocked: false, blockedTitleIds: [], language: "English", interests: ["Thriller", "Drama"], createdAt: daysAgo(60), ...extra });
const mkSub = (userId: string, planId: string, status: Subscription["status"], started: number, renewIn: number, extra: Partial<Subscription> = {}): Subscription => ({
  id: userId, userId, planId, status, startedAt: daysAgo(started), renewsAt: daysFromNow(renewIn), cyclesPaid: 1, mandate: { status: "active", method: "UPI AutoPay (demo)", consentedAt: daysAgo(started) }, ...extra });
const mkDevice = (id: string, userId: string, name: string, kind: Device["kind"], ago = 1): Device => ({ id, userId, name, kind, createdAt: daysAgo(30), lastActive: daysAgo(ago) });

function seedPeople() {
  const put = store.put.bind(store);
  const demoUsers: User[] = [
    mkUser("u-family", "family@imaxx.demo", "Aarav Sharma", { demo: true, referralCode: "AARAV100", language: "Hindi", whatsappPhone: "" }),
    mkUser("u-basic", "basic@imaxx.demo", "Basic Bhavna", { demo: true, referralCode: "BHAVN100" }),
    mkUser("u-new", "new@imaxx.demo", "Newcomer Nikhil", { demo: true, referralCode: "NIKHI100", createdAt: daysAgo(1) }),
    mkUser("u-limit", "limit@imaxx.demo", "Limit Lakshmi", { demo: true, referralCode: "LAKSH100" }),
  ];
  demoUsers.forEach((u) => { put("users", u); put("settings", { id: `pw:${u.id}`, hash: hash(PW) }); });

  [
    mkProfile("p-aarav", "u-family", "Aarav", "#FFB33C", { language: "Hindi" }),
    mkProfile("p-meera", "u-family", "Meera", "#3CC7FF", { pinLocked: true, pin: "1234", interests: ["Romance", "Music"] }),
    mkProfile("p-kiddo", "u-family", "Kiddo", "#7DD87F", { kids: true, maxAge: 7, dailyLimitMin: 60, interests: ["Animation", "Family"] }),
    mkProfile("p-basic", "u-basic", "Bhavna", "#FFB33C"), mkProfile("p-new", "u-new", "Nikhil", "#FF7A8A"), mkProfile("p-limit", "u-limit", "Lakshmi", "#B28CFF"),
  ].forEach((p) => put("profiles", p));

  put("subscriptions", mkSub("u-family", "premium-quarterly", "active", 20, 70, { cyclesPaid: 2 }));
  put("subscriptions", mkSub("u-basic", "basic-monthly", "active", 18, 12));
  put("subscriptions", mkSub("u-limit", "basic-monthly", "active", 8, 22));
  // u-new intentionally has no plan: it can subscribe, rent and buy.

  // devices: u-basic has one TV that is streaming right now (holds the only screen)
  [mkDevice("d-fam-tv", "u-family", "Living Room TV", "tv", 0), mkDevice("d-fam-phone", "u-family", "Aarav's phone", "mobile", 2),
   mkDevice("d-basic-tv", "u-basic", "Bedroom TV", "tv", 0),
   mkDevice("d-limit-1", "u-limit", "Old Android phone", "mobile", 3), mkDevice("d-limit-2", "u-limit", "Hall TV", "tv", 1)].forEach((d) => put("devices", d));
  const hold: PlaybackSession = { id: "pb-hold-basic", userId: "u-basic", profileId: "p-basic", deviceId: "d-basic-tv", titleId: "dark-water", episodeId: "dark-water-s1e1", startedAt: daysAgo(0), lastBeat: Date.now(), demoHold: true, deviceName: "Bedroom TV" };
  put("playback", hold);

  // watch history for family profiles
  const prog = (profileId: string, titleId: string, pos: number, extra: Partial<Progress> = {}, ep?: string): Progress => ({
    id: `${profileId}:${titleId}:${ep ?? ""}`, profileId, titleId, episodeId: ep, positionSec: pos, durationSec: 24, updatedAt: daysAgo(extra.completed ? 5 : 1), completed: false, ...extra });
  [prog("p-aarav", "neon-district", 11), prog("p-aarav", "dark-water", 9, {}, "dark-water-s1e2"), prog("p-aarav", "midnight-raga", 24, { completed: true }),
   prog("p-meera", "saffron-skies", 7), prog("p-meera", "midnight-raga", 15),
   prog("p-kiddo", "tigers-tale", 10), prog("p-kiddo", "little-explorers", 5, {}, "little-explorers-s1e1")].forEach((p) => put("progress", p));
  ["neon-district", "iron-harbor", "the-last-monsoon"].forEach((t) => put("watchlist", { id: `p-aarav:${t}`, profileId: "p-aarav", titleId: t, createdAt: daysAgo(3) }));
  ["tigers-tale", "paper-lantern"].forEach((t) => put("watchlist", { id: `p-kiddo:${t}`, profileId: "p-kiddo", titleId: t, createdAt: daysAgo(3) }));

  // rewards (family)
  const L = (n: number, kind: LedgerEntry["kind"], coins: number, label: string, key: string, ago: number): LedgerEntry => ({
    id: `led-fam-${n}`, userId: "u-family", kind, coins, label, dedupeKey: key, createdAt: daysAgo(ago), expiresAt: coins > 0 ? daysFromNow(90 - ago) : undefined });
  [L(1, "signup", 50, "Welcome bonus", "signup", 60), L(2, "profile", 25, "Completed profile", "profile", 59), L(3, "checkin", 5, "Daily check-in", `checkin:${dayKey(Date.now() - 2 * 864e5)}`, 2),
   L(4, "checkin", 5, "Daily check-in", `checkin:${dayKey(Date.now() - 1 * 864e5)}`, 1), L(5, "watch", 10, "Watched 30 minutes", "watch:seed1", 3), L(6, "referral", 100, "Friend joined: Rohan", "ref:u-r1", 20)].forEach((e) => put("ledger", e));
  const refs: Referral[] = [
    { id: "ref-1", referrerId: "u-family", inviteeId: "u-r1", inviteeName: "Rohan Gupta", code: "AARAV100", status: "qualified", createdAt: daysAgo(20), qualifiedAt: daysAgo(20) },
    { id: "ref-2", referrerId: "u-family", inviteeId: "u-r2", inviteeName: "Ishita Rao", code: "AARAV100", status: "verified", createdAt: daysAgo(6) },
    { id: "ref-3", referrerId: "u-family", inviteeId: "u-r3", inviteeName: "Pending invitee", code: "AARAV100", status: "signed_up", createdAt: daysAgo(1) },
  ];
  refs.forEach((r) => put("referrals", r));
  // 'u-family' rentals: Desert Run (active) and Iron Harbor (expired) so My Titles shows both
  const ent = (id: string, titleId: string, kind: Entitlement["kind"], granted: number, hours?: number): Entitlement => ({ id, userId: "u-family", titleId, kind, grantedAt: daysAgo(granted), expiresAt: hours ? new Date(Date.now() - granted * 864e5 + hours * 36e5).toISOString() : undefined, checkoutId: `co-seed-${id}` });
  put("entitlements", ent("ent-1", "desert-run", "rent", 0.5, 48));
  put("entitlements", ent("ent-2", "iron-harbor", "rent", 6, 48));
  put("entitlements", ent("ent-3", "thunder-road", "buy", 12));

  // notifications
  const n = (id: string, kind: Notification["kind"], title: string, body: string, ago: number, simulated = false): Notification => ({ id, userId: "u-family", kind, title, body, createdAt: daysAgo(ago), read: false, simulated, channel: simulated ? "whatsapp" : "in_app" });
  [n("n-1", "renewal", "Plan renews in 70 days", "Premium quarterly renews by UPI AutoPay (demo).", 1), n("n-2", "release", "New: Kaveri Files", "A new Tamil crime series is now streaming.", 2, true), n("n-3", "reward", "5 coins earned", "Daily check-in streak: 2 days.", 1)].forEach((x) => put("notifications", x));

  // synthetic subscribers, transactions, entitlements for analytics
  const names = ["Rohan Gupta", "Ishita Rao", "Kabir Sethi", "Anaya Menon", "Vikram Bose", "Tara Iyer", "Dev Kulkarni", "Nisha Das", "Arjun Nair", "Leela Pillai", "Sameer Chopra", "Zoya Khan", "Kiran Patel", "Rhea Shah"];
  const planIds = PLANS.map((p) => p.id);
  names.forEach((nm, i) => {
    const id = `u-s${i + 1}`;
    const u = mkUser(id, `${nm.toLowerCase().replace(" ", ".")}@example.demo`, nm, { createdAt: daysAgo(80 - i * 5), referralCode: nm.split(" ")[0].toUpperCase().slice(0, 5) + "200" });
    put("users", u); put("settings", { id: `pw:${id}`, hash: hash(PW) });
    put("profiles", mkProfile(`p-s${i + 1}`, id, nm.split(" ")[0], "#FFB33C"));
    const pid = planIds[i % planIds.length];
    const p = PLANS.find((x) => x.id === pid)!;
    const cancelled = i % 5 === 4;
    const started = 70 - i * 4;
    put("subscriptions", mkSub(id, pid, cancelled ? "cancelled" : "active", started, cancelled ? -2 : 25 + i, { cancelledAt: cancelled ? daysAgo(6 + i) : undefined, mandate: { status: cancelled ? "cancelled" : "active", method: "UPI AutoPay (demo)" } }));
    const tx: Transaction = { id: `tx-s${i + 1}`, userId: id, kind: "plan", targetName: `${p.name} ${p.period}`, amount: p.price, status: "succeeded", invoiceNo: `DEMO-INV-${1000 + i}`, createdAt: daysAgo(started) };
    put("transactions", tx);
    if (i % 3 === 0) put("transactions", { ...tx, id: `tx-s${i + 1}b`, kind: "rent", targetName: "Iron Harbor (rent)", amount: 79, invoiceNo: `DEMO-INV-${2000 + i}`, createdAt: daysAgo(started / 2) } as Transaction);
    if (i === 6) put("transactions", { ...tx, id: "tx-fail-1", status: "failed", kind: "renewal", note: "AutoPay debit declined (demo)", createdAt: daysAgo(3), invoiceNo: "DEMO-INV-F1" } as Transaction);
  });
  put("transactions", { id: "tx-family-1", userId: "u-family", kind: "plan", targetName: "Premium quarterly", amount: 799, status: "succeeded", invoiceNo: "DEMO-INV-3001", createdAt: daysAgo(20) } as Transaction);
  put("transactions", { id: "tx-family-0", userId: "u-family", kind: "plan", targetName: "Premium quarterly", amount: 799, status: "succeeded", invoiceNo: "DEMO-INV-3000", createdAt: daysAgo(110) } as Transaction);
  put("transactions", { id: "tx-family-2", userId: "u-family", kind: "rent", targetName: "Desert Run (rent)", amount: 59, status: "succeeded", invoiceNo: "DEMO-INV-3002", createdAt: daysAgo(0.5) } as Transaction);
  put("transactions", { id: "tx-basic-1", userId: "u-basic", kind: "plan", targetName: "Basic monthly", amount: 149, status: "succeeded", invoiceNo: "DEMO-INV-3003", createdAt: daysAgo(18) } as Transaction);
  const dummyCheckout: Checkout = { id: "co-seed-1", userId: "u-family", kind: "plan", targetId: "premium-quarterly", targetName: "Premium quarterly", listAmount: 799, discount: 0, amount: 799, trial: false, intro: false, change: "new", status: "succeeded", attempts: 1, createdAt: daysAgo(20), updatedAt: daysAgo(20), autopayConsent: true };
  put("checkouts", dummyCheckout);
}

function seedSupportAndModeration() {
  const put = store.put.bind(store);
  const reviews: Review[] = [
    { id: "rev-1", titleId: "the-last-monsoon", userId: "u-family", author: "Aarav", rating: 5, body: "The rain sequences are unreal. Worth it for the ferry scene alone.", status: "visible", createdAt: daysAgo(4) },
    { id: "rev-2", titleId: "the-last-monsoon", userId: "u-s1", author: "Rohan", rating: 4, body: "Slow start, big payoff.", status: "visible", createdAt: daysAgo(6) },
    { id: "rev-3", titleId: "neon-district", userId: "u-s2", author: "Ishita", rating: 4, body: "Great look and sound design.", status: "visible", createdAt: daysAgo(8) },
    { id: "rev-4", titleId: "neon-district", userId: "u-s3", author: "Kabir", rating: 1, body: "Spoiler: the courier dies at the end. Terrible film, avoid and click my link bit.ly/free-coins", status: "pending", createdAt: daysAgo(1) },
    { id: "rev-5", titleId: "dark-water", userId: "u-s4", author: "Anaya", rating: 5, body: "Best crime series of the year.", status: "visible", createdAt: daysAgo(3) },
    { id: "rev-6", titleId: "midnight-raga", userId: "u-s5", author: "Vikram", rating: 5, body: "The final song gave me chills.", status: "visible", createdAt: daysAgo(12) },
    { id: "rev-7", titleId: "iron-harbor", userId: "u-s6", author: "Tara", rating: 3, body: "Fun, if loud.", status: "visible", createdAt: daysAgo(2) },
  ];
  reviews.forEach((r) => put("reviews", r));
  const reports: Report[] = [
    { id: "rep-1", targetKind: "review", targetId: "rev-4", userId: "u-family", reason: "Spam or scam link", details: "Contains a link asking for coins.", status: "open", createdAt: daysAgo(1) },
    { id: "rep-2", targetKind: "title", targetId: "ghost-of-jaipur", userId: "u-s7", reason: "Wrong age rating", details: "Should be flagged for strong violence.", status: "open", createdAt: daysAgo(2) },
  ];
  reports.forEach((r) => put("reports", r));
  const tickets: Ticket[] = [
    { id: "tk-1", userId: "u-family", subject: "Autopay shows the wrong date", category: "payments", status: "pending", priority: "normal", createdAt: daysAgo(3), updatedAt: daysAgo(2), messages: [
      { id: "m1", from: "user", author: "Aarav Sharma", body: "My renewal date looks a day early.", at: daysAgo(3) }, { id: "m2", from: "staff", author: "Sana Support", body: "Thanks Aarav. We are checking the mandate schedule and will reply today.", at: daysAgo(2) }] },
    { id: "tk-2", userId: "u-basic", subject: "Video buffers on mobile data", category: "playback", status: "open", priority: "high", createdAt: daysAgo(1), updatedAt: daysAgo(1), messages: [{ id: "m1", from: "user", author: "Basic Bhavna", body: "720p stutters. Is data saver on by default?", at: daysAgo(1) }] },
    { id: "tk-3", userId: "u-s3", subject: "OTP not arriving", category: "login", status: "resolved", priority: "low", createdAt: daysAgo(9), updatedAt: daysAgo(8), messages: [{ id: "m1", from: "user", author: "Kabir Sethi", body: "No OTP at login.", at: daysAgo(9) }, { id: "m2", from: "staff", author: "Sana Support", body: "Fixed after a resend. Closing.", at: daysAgo(8) }] },
  ];
  tickets.forEach((t) => put("tickets", t));
}

registerSeeder(seed);
export { PW, PLANS };
