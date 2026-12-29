/**
 * My List, history, resume points, recommendations, ratings and reports: how the real API's answers become the shapes the
 * screens already use, and what to tell the viewer for each documented error code. Nothing here is invented: a field the
 * API does not send stays empty and the screen leaves it out.
 */
import type { Progress, Review, TitleCard, TitleDetail } from "../contracts";
import { toCard } from "./adapter";
import { ApiClientError } from "./core";
import type { ApiContinueItem, ApiHistoryItem, ApiMyReview, ApiResume, ApiReview, ApiWatchlistItem, ProblemReason, ReviewReportReason } from "./real";
import type { HistoryRow } from "./viewer";

const label = (r: ApiResume | null | undefined) => (r?.seasonNumber && r.episodeNumber ? `S${r.seasonNumber}:E${r.episodeNumber}` : undefined);
/** "S1 · E4 · The Return" for a series card; nothing for a movie (its resume point has no episode). */
export function episodeLine(r: ApiResume | null | undefined): string | undefined {
  if (!r?.seasonNumber || !r.episodeNumber) return undefined;
  return [`S${r.seasonNumber}`, `E${r.episodeNumber}`, r.episodeTitle?.trim()].filter(Boolean).join(" · ");
}

/** 0–100 from the server's own percentage, else worked out from the position. Null when the API gave neither. */
export function resumePercent(r: ApiResume | null | undefined): number | undefined {
  if (!r) return undefined;
  if (typeof r.progressPercent === "number") return Math.max(0, Math.min(100, Math.round(r.progressPercent)));
  if (r.durationSeconds && r.durationSeconds > 0) return Math.max(0, Math.min(100, Math.round((r.positionSeconds / r.durationSeconds) * 100)));
  return undefined;
}

export const toWatchlistCard = (i: ApiWatchlistItem): TitleCard => ({ ...toCard(i), inWatchlist: true });

/** A Continue watching card: the progress bar and the "S1:E2" tag come from the resume point. */
export const toContinueCard = (i: ApiContinueItem): TitleCard => ({ ...toCard(i), progressPct: resumePercent(i.resume), episodeLabel: i.type === "series" ? episodeLine(i.resume) : undefined });

/** Watch history. The resume point (episode, position) only exists for unfinished titles, so it is matched from Continue watching. */
export function toHistoryRow(h: ApiHistoryItem, resume?: ApiContinueItem): HistoryRow {
  const r = h.completed ? undefined : resume?.resume;
  return {
    ...toCard(h), watchedAt: h.lastWatchedAt, completed: h.completed, positionSec: r?.positionSeconds ?? 0,
    episodeId: r?.episodeId ?? undefined, progressPct: resumePercent(r), episodeLabel: h.type === "series" ? episodeLine(r) : undefined,
  };
}

/** The viewer's saved place in this title, in the shape the title page already reads (`progress`, `nextUp`). */
export function toTitleProgress(i: ApiContinueItem, profileId: string): Pick<TitleDetail, "progress" | "nextUp"> {
  const r = i.resume;
  if (!r) return {};
  const progress: Progress = { id: i.id, profileId, titleId: i.id, episodeId: r.episodeId ?? undefined, positionSec: r.positionSeconds, durationSec: r.durationSeconds ?? 0, updatedAt: i.lastWatchedAt, completed: false };
  return { progress, nextUp: r.episodeId ? { episodeId: r.episodeId, label: label(r) ?? "" } : undefined };
}

export const toReview = (r: ApiReview, titleId: string): Review => ({
  id: r.id, titleId, userId: "", author: r.author.name, rating: r.rating, body: r.body ?? "", status: "visible", createdAt: r.createdAt, isMine: r.isMine, edited: r.edited,
});
/** The answer to saving a rating: the viewer's own review (which may be hidden by moderation, and the author still sees it). */
export const toMyReview = (r: ApiMyReview, titleId: string, author: string): Review => ({
  id: r.id, titleId, userId: "", author, rating: r.rating, body: r.body ?? "", status: r.status === "hidden" ? "hidden" : "visible", createdAt: r.createdAt, isMine: true,
});

/** The reasons the report forms offer, in the words shown and the value the API takes. */
export const REVIEW_REPORT_REASONS: { label: string; value: ReviewReportReason }[] = [
  { label: "Spam", value: "spam" }, { label: "Offensive or abusive", value: "offensive" }, { label: "Spoiler", value: "spoiler" }, { label: "Something else", value: "other" },
];
export const PROBLEM_REASONS: { label: string; value: ProblemReason }[] = [
  { label: "Video will not play", value: "not_playing" }, { label: "Keeps buffering", value: "buffering" }, { label: "Audio out of sync", value: "audio_out_of_sync" },
  { label: "Wrong subtitles", value: "wrong_subtitles" }, { label: "Wrong audio language", value: "wrong_audio_language" }, { label: "Poor picture quality", value: "poor_quality" },
  { label: "Inappropriate content", value: "inappropriate_content" }, { label: "Wrong title information", value: "wrong_information" }, { label: "Something else", value: "other" },
];

/** What to say for the documented error codes of these endpoints. Anything else keeps the server's own text. */
const MESSAGES: Record<string, string> = {
  PROFILE_REQUIRED: "Choose who is watching first.",
  PROFILE_LOCKED: "Enter the parental PIN to use this profile.",
  UNAUTHORIZED: "Please log in to do that.",
  TITLE_NOT_FOUND: "That title is not available.",
  REVIEW_TEXT_NOT_ALLOWED: "Kids profiles can give stars but cannot write a review.",
  CANNOT_REPORT_OWN: "You cannot report your own review.",
  NOTHING_TO_REPORT: "There is nothing to report on this review.",
  ALREADY_REPORTED: "You have already reported this review.",
  TOO_MANY_REPORTS: "You have sent too many reports. Try again in an hour.",
};

/** The same error, with a message for the code when there is one. The status and code stay as the server sent them. */
export function engageError(e: unknown): unknown {
  if (!(e instanceof ApiClientError)) return e;
  const message = MESSAGES[e.code] ?? e.message;
  return message === e.message ? e : new ApiClientError(e.status, e.code, message, e.details);
}
