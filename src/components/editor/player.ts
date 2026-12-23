"use client";

import { useState, useSyncExternalStore } from "react";

// The editor's playback, counted in frames. It lives outside React: only what shows the current
// frame (the timecode, the playhead) redraws while the video plays.

export const SPEEDS = [1, 2, 0.5, 0.25];

type State = { playing: boolean; speed: number; muted: boolean; duration: number; fps: number };

export class Player {
  private video: HTMLVideoElement | null = null;
  private frame = 0;
  private state: State;
  private frameListeners = new Set<() => void>();
  private stateListeners = new Set<() => void>();
  // A seek asked for while the last one is still landing: only the newest is worth doing.
  private waiting: number | null = null;
  private loop = 0;

  constructor(duration: number, fps: number) {
    this.state = { playing: false, speed: 1, muted: false, duration, fps };
  }

  get = () => this.frame;
  snapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.frameListeners.add(fn);
    return () => void this.frameListeners.delete(fn);
  };
  onState = (fn: () => void) => {
    this.stateListeners.add(fn);
    return () => void this.stateListeners.delete(fn);
  };
  get last() {
    return Math.max(0, Math.round(this.state.duration * this.state.fps) - 1);
  }

  // The <video> on the stage (its ref).
  attach = (video: HTMLVideoElement | null) => {
    this.stopLoop();
    this.video = video;
    this.waiting = null;
    if (!video) return this.set({ playing: false });
    if (video.readyState > 0) this.loaded();
  };
  loaded = () => {
    const v = this.video;
    if (!v) return;
    if (Number.isFinite(v.duration)) this.set({ duration: v.duration });
    v.playbackRate = this.state.speed;
    // Another version opens where the last one was.
    this.put(Math.min(this.frame, this.last));
    this.show(this.frame);
  };
  // Another version's own length and frame rate, before its file is there.
  measure = (duration: number, fps: number) => {
    if (duration && (duration !== this.state.duration || fps !== this.state.fps)) this.set({ duration, fps });
  };

  seek = (frame: number) => {
    const to = Math.max(0, Math.min(this.last, Math.round(frame)));
    this.video?.pause();
    this.put(to);
    this.show(to);
  };
  play = () => {
    const v = this.video;
    if (!v) return;
    if (this.frame >= this.last) v.currentTime = 0;
    v.playbackRate = this.state.speed;
    v.play().catch(() => {});
  };
  pause = () => this.video?.pause();
  toggle = () => (this.state.playing ? this.pause() : this.play());
  speed = (to?: number) => {
    const next = to ?? SPEEDS[(SPEEDS.indexOf(this.state.speed) + 1) % SPEEDS.length];
    if (this.video) this.video.playbackRate = next;
    this.set({ speed: next });
  };
  mute = () => this.set({ muted: !this.state.muted });

  events = {
    onLoadedMetadata: () => this.loaded(),
    onPlay: () => {
      this.set({ playing: true });
      this.follow();
    },
    onPause: () => {
      this.set({ playing: false });
      this.stopLoop();
    },
    onSeeked: () => {
      if (this.waiting !== null) this.show(this.waiting);
    },
  };

  private show(frame: number) {
    const v = this.video;
    if (!v || v.readyState === 0) return;
    if (v.seeking) {
      this.waiting = frame;
      return;
    }
    this.waiting = null;
    // The middle of the frame: rounding can't land on its neighbour.
    v.currentTime = (frame + 0.5) / this.state.fps;
  }
  // While it plays, the frame on screen (its own time where the browser gives it).
  private follow() {
    this.stopLoop();
    const tick = (_: number, meta?: { mediaTime: number }) => {
      const v = this.video;
      if (!v) return;
      const at = meta ? Math.round(meta.mediaTime * this.state.fps) : Math.floor(v.currentTime * this.state.fps);
      if (!v.paused) this.put(Math.min(this.last, at));
      next(v);
    };
    const next = (v: HTMLVideoElement) => {
      this.loop = "requestVideoFrameCallback" in v ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    };
    if (this.video) next(this.video);
  }
  private stopLoop() {
    if (this.video && "cancelVideoFrameCallback" in this.video) this.video.cancelVideoFrameCallback(this.loop);
    else cancelAnimationFrame(this.loop);
  }
  private put(frame: number) {
    if (frame === this.frame) return;
    this.frame = frame;
    this.frameListeners.forEach((fn) => fn());
  }
  private set(part: Partial<State>) {
    this.state = { ...this.state, ...part };
    this.stateListeners.forEach((fn) => fn());
  }
}

export function usePlayer(duration: number, fps: number) {
  const [player] = useState(() => new Player(duration, fps));
  const state = useSyncExternalStore(player.onState, player.snapshot, player.snapshot);
  return { player, ...state };
}
export const useFrame = (player: Player) => useSyncExternalStore(player.subscribe, player.get, player.get);

// Signed links change at every refresh: a playing video keeps the one it started with, and takes
// a new one only for another file, or when its own has expired.
export function useSteadyUrl(url: string | null) {
  const [kept, setKept] = useState(url);
  const file = (u: string | null) => u?.split("?")[0] ?? null;
  if (file(kept) !== file(url)) setKept(url);
  return { url: file(kept) === file(url) ? kept : url, renew: () => setKept(url) };
}
