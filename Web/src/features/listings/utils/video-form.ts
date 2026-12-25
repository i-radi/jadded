/** How the listing form treats its one video (STORY-038). */
export interface VideoFormInput {
  /** `undefined` = unchanged, `null` = remove, otherwise a new upload. */
  videoId: string | null | undefined;
  mode: "create" | "edit";
  hasSavedVideo: boolean;
  /** `null` while no category is chosen (or the tree is still loading). */
  category: { id: string; allowsVideo?: boolean } | null;
  savedCategoryId?: string;
}

export function resolveVideoForm({
  videoId,
  mode,
  hasSavedVideo,
  category,
  savedCategoryId,
}: VideoFormInput) {
  const canUpload = category?.allowsVideo === true;
  // A saved video stays valid if the Admin later switches the category off.
  const keepsSaved =
    hasSavedVideo && videoId === undefined && category?.id === savedCategoryId;
  const blocked = category !== null && !canUpload && !keepsSaved;
  const hasVideo =
    typeof videoId === "string" || (videoId === undefined && hasSavedVideo);
  const next = blocked ? (hasSavedVideo ? null : undefined) : videoId;

  return {
    canUpload,
    visible: canUpload || keepsSaved,
    /** A video is about to be dropped because of the category. */
    clears: blocked && hasVideo,
    /** Omitted = keep; `null` is only meaningful on an update. */
    payload:
      next !== undefined && (mode === "edit" || next)
        ? { videoId: next }
        : {},
  };
}
