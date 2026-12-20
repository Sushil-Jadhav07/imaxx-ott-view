/** The `device` object sent with every real sign-in (USER_API.md, "The device object"). */
import type { KeyStore } from "./realCore";

export type DevicePlatform = "web" | "android_tv";
export interface DeviceInfo { deviceId: string; platform: DevicePlatform; deviceName: string; appVersion: string }

// The TV preview gets its own id: one device holds one session, so sharing the web id would sign the browser out.
const KEYS: Record<DevicePlatform, string> = { web: "imaxx.deviceId", android_tv: "imaxx.tvDeviceId" };

function uuid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID needs a secure context (https or localhost); this covers opening the app by LAN IP.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function browserName(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

export function getDevice(platform: DevicePlatform = "web", store: KeyStore = window.localStorage): DeviceInfo {
  let deviceId = store.getItem(KEYS[platform]);
  if (!deviceId) { deviceId = uuid(); store.setItem(KEYS[platform], deviceId); }
  return {
    deviceId, platform,
    deviceName: platform === "android_tv" ? "TV preview (browser)" : browserName(typeof navigator === "undefined" ? "" : navigator.userAgent),
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? "0.1.0",
  };
}
