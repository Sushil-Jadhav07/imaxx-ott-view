import { AVATAR_COLORS, colorAvatar } from "@/api-client/adapter";

/**
 * Twelve original, abstract avatars for the keys avatar_01 … avatar_12. Each sits on the colour that key has always had
 * (AVATAR_COLORS), so a profile keeps its colour when it gets a face. Drawn here as plain SVG: no files, no characters.
 */
const INK = "#14110b";
const FACES: ((bg: string) => React.ReactNode)[] = [
  // 01 smile
  () => <><circle cx="24" cy="28" r="3.2" fill={INK} /><circle cx="40" cy="28" r="3.2" fill={INK} /><path d="M21 40c3.2 5.5 18.8 5.5 22 0" stroke={INK} strokeWidth="3.4" strokeLinecap="round" fill="none" /></>,
  // 02 cat
  () => <><path d="M14 26 17 10l12 9M50 26 47 10l-12 9" fill={INK} /><circle cx="24" cy="32" r="3" fill={INK} /><circle cx="40" cy="32" r="3" fill={INK} /><path d="M29 41c1.5 2 4.5 2 6 0M32 39v3" stroke={INK} strokeWidth="2.6" strokeLinecap="round" fill="none" /></>,
  // 03 robot
  () => <><rect x="15" y="20" width="34" height="28" rx="7" fill={INK} /><circle cx="25" cy="33" r="4" fill="#fff" /><circle cx="39" cy="33" r="4" fill="#fff" /><path d="M32 20v-7" stroke={INK} strokeWidth="3" strokeLinecap="round" /><circle cx="32" cy="11" r="3" fill={INK} /><path d="M26 42h12" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></>,
  // 04 sun
  () => <><g stroke={INK} strokeWidth="3" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M32 9v6" transform={`rotate(${a} 32 32)`} />)}</g><circle cx="32" cy="32" r="12" fill={INK} /><circle cx="28" cy="30" r="2" fill="#fff" /><circle cx="36" cy="30" r="2" fill="#fff" /></>,
  // 05 moon
  () => <><path d="M40 13a19 19 0 1 0 0 38 15 15 0 0 1 0-38Z" fill={INK} /><circle cx="44" cy="22" r="2.4" fill="#fff" /><circle cx="50" cy="34" r="1.8" fill="#fff" /><circle cx="43" cy="46" r="2.2" fill="#fff" /></>,
  // 06 bear
  () => <><circle cx="17" cy="19" r="7" fill={INK} /><circle cx="47" cy="19" r="7" fill={INK} /><circle cx="32" cy="34" r="17" fill={INK} opacity=".92" /><circle cx="25" cy="31" r="2.6" fill="#fff" /><circle cx="39" cy="31" r="2.6" fill="#fff" /><ellipse cx="32" cy="40" rx="6" ry="4.5" fill="#fff" /><circle cx="32" cy="38.5" r="2" fill={INK} /></>,
  // 07 alien
  () => <><path d="M32 10c13 0 20 12 17 24-2 9-9 18-17 18S17 43 15 34C12 22 19 10 32 10Z" fill={INK} /><ellipse cx="24" cy="31" rx="5.5" ry="8" fill="#fff" transform="rotate(-22 24 31)" /><ellipse cx="40" cy="31" rx="5.5" ry="8" fill="#fff" transform="rotate(22 40 31)" /></>,
  // 08 star
  () => <><path d="m32 9 6.2 14.2 15.4 1.4-11.7 10.2 3.5 15.1L32 42.2 18.6 49.9l3.5-15.1L10.4 24.6l15.4-1.4Z" fill={INK} /><circle cx="27" cy="32" r="2" fill="#fff" /><circle cx="37" cy="32" r="2" fill="#fff" /></>,
  // 09 ghost
  () => <><path d="M14 52V30a18 18 0 0 1 36 0v22l-6-5-6 5-6-5-6 5-6-5Z" fill={INK} /><circle cx="25" cy="30" r="3.4" fill="#fff" /><circle cx="39" cy="30" r="3.4" fill="#fff" /><ellipse cx="32" cy="40" rx="3" ry="3.6" fill="#fff" /></>,
  // 10 waves
  () => <><g stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none"><path d="M10 24c5-6 9-6 14 0s9 6 14 0 9-6 16 0" /><path d="M10 34c5-6 9-6 14 0s9 6 14 0 9-6 16 0" /><path d="M10 44c5-6 9-6 14 0s9 6 14 0 9-6 16 0" /></g></>,
  // 11 leaf
  () => <><path d="M14 50C12 26 26 12 50 14c2 24-12 38-36 36Z" fill={INK} /><path d="M18 46c8-10 16-17 26-24" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" /><circle cx="30" cy="30" r="1.8" fill="#fff" /><circle cx="38" cy="26" r="1.8" fill="#fff" /></>,
  // 12 cube
  () => <><path d="m32 10 19 10.5v23L32 54 13 43.5v-23Z" fill={INK} /><path d="M13 20.5 32 31l19-10.5M32 31v23" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" fill="none" opacity=".85" /></>,
];

/** "avatar_07" → 6, or -1 when the key is not one of ours. */
const indexOf = (key: string) => { const n = Number(/^avatar_(\d+)$/.exec(key)?.[1]); return n >= 1 && n <= FACES.length ? n - 1 : -1; };

/** The picture for an avatar key, on its own colour. Falls back to the first letter when the key is unknown. */
export function Avatar({ avatarKey, color, name = "", className = "size-10" }: { avatarKey?: string; color?: string; name?: string; className?: string }) {
  const i = avatarKey ? indexOf(avatarKey) : color ? AVATAR_COLORS.indexOf(color) : -1;
  if (i < 0) return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-bold text-black ${className}`} style={{ background: color ?? AVATAR_COLORS[0] }}>{name.trim()[0]?.toUpperCase() ?? "?"}</span>;
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={`shrink-0 rounded-full ${className}`}>
      <rect width="64" height="64" fill={AVATAR_COLORS[i]} />
      {FACES[i](AVATAR_COLORS[i])}
    </svg>
  );
}

/** For a profile as the screens hold it (`color` is the avatar's colour). */
export const ProfileAvatar = ({ p, className }: { p: { name: string; color: string }; className?: string }) => <Avatar avatarKey={AVATAR_COLORS.includes(p.color) ? colorAvatar(p.color) : undefined} color={p.color} name={p.name} className={className} />;
