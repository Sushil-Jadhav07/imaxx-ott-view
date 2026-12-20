/** Maps real API shapes onto the shapes the existing screens already use (`Me`, `Profile`, `Device`). */
import type { Device, Me, Profile, ProfileInput, User } from "../contracts";
import type { AgeRating, ApiDevice, ApiProfile, ApiUser, ProfileBody, ProfileList } from "./real";

/** avatar_01 … avatar_12, in order. The first six are the colours the demo already used. */
export const AVATAR_COLORS = ["#FFB33C", "#3CC7FF", "#7DD87F", "#FF7A8A", "#B28CFF", "#FF9F5A", "#F2D14E", "#4FD1C5", "#F687B3", "#90CDF4", "#B7E36B", "#D9B38C"];

export const avatarColor = (avatar: string | null | undefined) => {
  const n = Number(/^avatar_(\d+)$/.exec(avatar ?? "")?.[1] ?? 1);
  return AVATAR_COLORS[(Math.max(1, n) - 1) % AVATAR_COLORS.length];
};
export const colorAvatar = (color: string) => `avatar_${String(Math.max(0, AVATAR_COLORS.indexOf(color)) + 1).padStart(2, "0")}`;

const AGE_BY_RATING: Record<AgeRating, number> = { U: 0, UA7: 7, UA13: 13, UA16: 16, A: 18 };
export const ratingToAge = (r: AgeRating, kids: boolean) => AGE_BY_RATING[r] ?? (kids ? 7 : 18);
export const ageToRating = (age: number): AgeRating => (age <= 0 ? "U" : age <= 7 ? "UA7" : age <= 13 ? "UA13" : age <= 16 ? "UA16" : "A");

export const toProfile = (p: ApiProfile, userId: string): Profile => ({
  id: p.id, userId, name: p.name, color: avatarColor(p.avatar), kids: p.isKids, maxAge: ratingToAge(p.maxAgeRating, p.isKids), pinLocked: p.isLocked,
  blockedTitleIds: [], language: p.language, interests: [], createdAt: p.createdAt,
});

export const toUser = (u: ApiUser): User => ({
  id: u.id, email: u.email ?? "", name: u.name, phone: u.phone ?? undefined, status: "active", verified: u.emailVerified, language: u.language,
  google: u.googleLinked, referralCode: "", notifications: { email: u.notificationPrefs.email, push: u.notificationPrefs.push, releases: u.notificationPrefs.newReleases, renewals: false, whatsapp: false },
  downloads: { quality: "720p", wifiOnly: true }, dataSaver: false, purchasePinRequired: false, createdAt: u.createdAt,
});

/** What the real screens need and the old `Me` shape has no room for. */
export interface RealMeExtra extends ProfileList { user: ApiUser }

export function toMe(user: ApiUser, list: ProfileList, storedProfileId: string | null | undefined, deviceId: string): Me & { real: RealMeExtra } {
  const active = list.profiles.find((p) => p.id === storedProfileId);
  return {
    user: toUser(user), profiles: list.profiles.map((p) => toProfile(p, user.id)),
    // A profile that needs the PIN again is not "active": the picker will ask for it.
    activeProfileId: active && !active.requiresPin ? active.id : undefined,
    deviceId, kind: "web", unreadNotifications: 0, pinGrants: {}, deviceBlocked: false,
    real: { ...list, user },
  };
}

/** Form values (demo-shaped) → request body. Only fields that are present are sent. */
export function toProfileBody(b: Partial<ProfileInput>): ProfileBody {
  const out: ProfileBody = {};
  if (b.name !== undefined) out.name = b.name;
  if (b.color !== undefined) out.avatar = colorAvatar(b.color);
  if (b.kids !== undefined) out.isKids = b.kids;
  if (b.maxAge !== undefined) out.maxAgeRating = ageToRating(b.maxAge);
  if (b.language !== undefined) out.language = b.language;
  if (b.pinLocked !== undefined) out.isLocked = b.pinLocked;
  if (b.pin) out.pin = b.pin;
  return out;
}

export const toDevice = (d: ApiDevice, userId: string): Device => ({
  id: d.id, userId, name: d.deviceName || d.platform, kind: d.platform === "web" ? "web" : /tv|stb/.test(d.platform) ? "tv" : "mobile",
  createdAt: d.loggedInAt, lastActive: d.lastSeenAt, current: d.isCurrent,
});
