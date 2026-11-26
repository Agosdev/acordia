import { getContext, prepareMidi, scheduleSamples, stop } from "./player";
import type { Instrument } from "./regions";

export type ProgressionMode = "chords" | "arpeggio";
export type TransportStatus = "idle" | "loading" | "playing" | "paused";
export const BEATS_PER_CHORD = 4;

type Position = { index: number; note: number | null };
type Cursor = { chord: number; note: number };
type Scheduled = {
  cursor: Cursor;
  start: number;
  offset?: number;
  endBeat: number;
  sound: ReturnType<typeof scheduleSamples>;
};
type Sample = Awaited<ReturnType<typeof prepareMidi>>[number];

export class ProgressionPlayer {
  private status: TransportStatus = "idle";
  private context!: AudioContext;
  private samples = new Map<number, Sample>();
  private pitches: number[][] = [];
  private instrument: Instrument = "piano";
  private mode: ProgressionMode = "chords";
  private repeat = false;
  private secondsPerBeat = 0.6;
  private anchorBeat = 0;
  private anchorTime = 0;
  private cursor: Cursor = { chord: 0, note: 0 };
  private pending: Scheduled[] = [];
  private sounding: Scheduled | undefined;
  private interval = 0;
  private frame = 0;
  private request = 0;
  private pausedOffset = 0;
  private position: Position | null = null;

  private readonly onStatus: (status: TransportStatus) => void;
  private readonly onPosition: (position: Position | null) => void;
  private readonly onError: (message: string) => void;

  constructor(onStatus: (status: TransportStatus) => void,
    onPosition: (position: Position | null) => void, onError: (message: string) => void) {
    this.onStatus = onStatus;
    this.onPosition = onPosition;
    this.onError = onError;
  }

  private setStatus(status: TransportStatus) {
    if (this.status !== status) {
      this.status = status;
      this.onStatus(status);
    }
  }

  private show(position: Position | null) {
    if (position?.index !== this.position?.index || position?.note !== this.position?.note) {
      this.position = position;
      this.onPosition(position);
    }
  }

  async play(pitches: number[][], instrument: Instrument, mode: ProgressionMode) {
    this.stop();
    if (!pitches.length) return;
    const request = this.request;
    this.setStatus("loading");
    try {
      const context = getContext(false);
      this.context = context;
      const midi = new Set<number>();
      for (const voicing of pitches) for (const pitch of voicing) midi.add(pitch);
      const unique = [...midi];
      const [samples] = await Promise.all([
        prepareMidi(unique, instrument, context),
        context.state === "suspended" ? context.resume() : undefined,
      ]);
      if (request !== this.request) return;
      this.samples = new Map(unique.map((midi, index) => [midi, samples[index]]));
      this.pitches = pitches;
      this.instrument = instrument;
      this.mode = mode;
      this.cursor = { chord: 0, note: 0 };
      this.anchorBeat = 0;
      this.resume();
    } catch (error) {
      if (request !== this.request) return;
      this.stop();
      this.onError(error instanceof Error ? error.message : "Error al reproducir la progresión");
    }
  }

  private timeAt(beat: number) {
    return this.anchorTime + (beat - this.anchorBeat) * this.secondsPerBeat;
  }

  private beatAt(time: number) {
    return this.anchorBeat + Math.max(0, time - this.anchorTime) / this.secondsPerBeat;
  }

  private count(notes: number[]) {
    return this.mode === "arpeggio" ? notes.length : 1;
  }

  private advance(now: number) {
    while (this.pending.length && this.pending[0].start <= now) {
      this.sounding = this.pending.shift();
    }
  }

  private rewindPending(now: number) {
    this.advance(now);
    if (this.pending.length) this.cursor = this.pending[0].cursor;
    for (const event of this.pending) event.sound.cancel();
    this.pending = [];
  }

  setTempo(bpm: number) {
    if (this.status === "playing") {
      const now = this.context.currentTime;
      this.rewindPending(now);
      this.anchorBeat = this.beatAt(now);
      this.anchorTime = Math.max(now, this.anchorTime);
      this.secondsPerBeat = 60 / bpm;
      if (this.sounding && this.sounding.endBeat > this.anchorBeat) {
        this.sounding.sound.endAt(this.timeAt(this.sounding.endBeat));
      }
      this.tick();
    } else {
      this.secondsPerBeat = 60 / bpm;
    }
  }

  setRepeat(repeat: boolean) {
    this.repeat = repeat;
    if (this.status !== "playing") return;
    this.rewindPending(this.context.currentTime);
    this.tick();
  }

  private tick = () => {
    const now = this.context.currentTime;
    this.advance(now);
    const lastChord = this.sounding?.cursor.chord ?? Math.floor(this.anchorBeat / BEATS_PER_CHORD);
    const endChord = (Math.floor(lastChord / this.pitches.length) + 1) * this.pitches.length;
    const horizon = now + 0.12;

    while (this.repeat || this.cursor.chord < endChord) {
      const cursor = this.cursor;
      const index = cursor.chord % this.pitches.length;
      const notes = this.pitches[index];
      const step = BEATS_PER_CHORD / this.count(notes);
      const beat = cursor.chord * BEATS_PER_CHORD + cursor.note * step;
      let start = this.timeAt(beat);
      if (start > horizon) break;
      if (start < now) {
        // If a browser stalls the scheduler, preserve the remaining attack spacing.
        this.anchorTime += now + 0.01 - start;
        start = this.timeAt(beat);
      }
      const endBeat = beat + step;
      const eventNotes = this.mode === "arpeggio" ? [notes[cursor.note]] : notes;
      const sound = scheduleSamples(this.context, eventNotes.map((midi) => this.samples.get(midi)!),
        this.instrument, start, { strum: false }, this.timeAt(endBeat));
      this.pending.push({ cursor, start, endBeat, sound });
      this.cursor = cursor.note + 1 < this.count(notes)
        ? { chord: cursor.chord, note: cursor.note + 1 }
        : { chord: cursor.chord + 1, note: 0 };
    }

    if (!this.repeat && this.cursor.chord >= endChord && now >= this.timeAt(endChord * BEATS_PER_CHORD)) {
      this.stop();
    }
  };

  private draw = () => {
    const now = this.context.currentTime;
    this.advance(now);
    if (this.sounding && now >= this.sounding.start && now < this.timeAt(this.sounding.endBeat)) {
      const { chord, note } = this.sounding.cursor;
      const index = chord % this.pitches.length;
      this.show({ index, note: this.mode === "arpeggio" ? this.pitches[index][note] : null });
    } else {
      this.show(null);
    }
    this.frame = requestAnimationFrame(this.draw);
  };

  pause() {
    if (this.status !== "playing") return;
    const now = this.context.currentTime;
    this.rewindPending(now);
    this.anchorBeat = this.beatAt(now);
    this.pausedOffset = this.sounding ? now - this.sounding.start + (this.sounding.offset ?? 0) : 0;
    this.clearTimers();
    stop(0.008);
    this.show(null);
    this.setStatus("paused");
  }

  resume() {
    if (this.status !== "paused" && this.status !== "loading") return;
    const paused = this.status === "paused";
    this.anchorTime = this.context.currentTime + (paused ? 0.012 : 0.045);
    if (paused && this.sounding && this.sounding.endBeat > this.anchorBeat) {
      const { cursor, endBeat } = this.sounding;
      const notes = this.pitches[cursor.chord % this.pitches.length];
      const eventNotes = this.mode === "arpeggio" ? [notes[cursor.note]] : notes;
      const start = this.anchorTime;
      const sound = scheduleSamples(this.context, eventNotes.map((midi) => this.samples.get(midi)!),
        this.instrument, start, { strum: false }, this.timeAt(endBeat), Math.max(0, this.pausedOffset));
      this.sounding = { cursor, start, endBeat, sound, offset: this.pausedOffset };
    } else {
      this.sounding = undefined;
    }
    this.setStatus("playing");
    this.interval = window.setInterval(this.tick, 25);
    this.frame = requestAnimationFrame(this.draw);
    this.tick();
  }

  private clearTimers() {
    window.clearInterval(this.interval);
    cancelAnimationFrame(this.frame);
  }

  stop() {
    this.request++;
    this.clearTimers();
    stop(this.status === "playing" ? 0.008 : undefined);
    this.samples.clear();
    this.pitches = [];
    this.pending = [];
    this.sounding = undefined;
    this.show(null);
    this.setStatus("idle");
  }
}
