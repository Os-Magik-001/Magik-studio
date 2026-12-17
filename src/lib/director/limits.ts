// How big a clip can be. The storage takes files up to 50 MB (the project's limit, checked on
// production on Dec 17): a clip over it can't be kept, so it is never sent.
export const MAX_CLIP_BYTES = 50 * 1024 * 1024;
// The live camera stops a take a little before, with room for the last piece still to come.
export const TAKE_BYTES = MAX_CLIP_BYTES - 4 * 1024 * 1024;
