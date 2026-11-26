/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProgressionPlayer } from "../src/audio/progressionPlayer";
import { getContext, prepareMidi, scheduleSamples } from "../src/audio/player";

vi.mock("../src/audio/player", () => ({
  getContext: vi.fn(),
  prepareMidi: vi.fn(),
  scheduleSamples: vi.fn(),
  stop: vi.fn(),
}));

describe("progression transport on the audio clock", () => {
  let origin: number;
  let transport: ProgressionPlayer;
  let position: ReturnType<typeof vi.fn>;
  let status: ReturnType<typeof vi.fn>;
  let events: { notes: number[]; start: number; end: number; offset: number; cancelled: boolean }[];

  beforeEach(() => {
    vi.useFakeTimers();
    origin = Date.now();
    position = vi.fn();
    status = vi.fn();
    events = [];
    const context = { get currentTime() { return (Date.now() - origin) / 1000; }, state: "running" };
    vi.mocked(getContext).mockReturnValue(context as AudioContext);
    vi.mocked(prepareMidi).mockImplementation(async (notes) => notes as never);
    vi.mocked(scheduleSamples).mockImplementation((_ctx, notes, _instrument, start, _options, end = 0, offset = 0) => {
      const event = { notes: notes as unknown as number[], start, end, offset, cancelled: false };
      events.push(event);
      return { cancel: () => { event.cancelled = true; }, endAt: (end) => { event.end = end; } };
    });
    transport = new ProgressionPlayer(status, position, vi.fn());
    transport.setTempo(240);
  });

  afterEach(() => {
    transport.stop();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it.each([1, 2, 4, 64])("plays %i chords for four beats each with bounded lookahead", async (length) => {
    const notes = Array.from({ length }, (_, index) => [60 + index % 12, 64, 67]);
    await transport.play(notes, "piano", "chords");
    expect(events).toHaveLength(1);
    vi.advanceTimersByTime((length + 0.15) * 1000);
    expect(events.map((event) => event.notes)).toEqual(notes);
    events.forEach((event, index) => {
      expect(event.start).toBeCloseTo(0.045 + index, 6);
      expect(event.end - event.start).toBeCloseTo(1, 6);
    });
    expect(status).toHaveBeenLastCalledWith("idle");
    expect(position).toHaveBeenLastCalledWith(null);
  });

  it("reschedules future triad and tetrad attacks exactly once after a tempo change", async () => {
    await transport.play([[64, 67, 72], [59, 63, 66, 69]], "piano", "arpeggio");
    vi.advanceTimersByTime(310);
    expect(events).toHaveLength(2);
    transport.setTempo(120);
    expect(events[1].cancelled).toBe(true);
    vi.advanceTimersByTime(4100);
    const audible = events.filter((event) => !event.cancelled);
    expect(audible.map((event) => event.notes[0])).toEqual([64, 67, 72, 59, 63, 66, 69]);
    expect(audible[1].start).toBeCloseTo(0.31 + (0.045 + 1 / 3 - 0.31) * 2, 6);
    expect(audible[0].end).toBeCloseTo(audible[1].start, 6);
    expect(audible[4].start - audible[3].start).toBeCloseTo(0.5, 6);
  });

  it("pauses at the current beat, resumes from the sample offset and stops at the end of a repeat", async () => {
    transport.setRepeat(true);
    await transport.play([[40, 47, 52]], "guitar", "arpeggio");
    vi.advanceTimersByTime(180);
    transport.pause();
    expect(status).toHaveBeenLastCalledWith("paused");
    expect(position).toHaveBeenLastCalledWith(null);
    vi.advanceTimersByTime(1500);
    expect(events).toHaveLength(1);
    transport.resume();
    expect(events[1].offset).toBeCloseTo(0.135, 6);
    vi.advanceTimersByTime(1050);
    expect(events.map((event) => event.notes[0]).slice(0, 5)).toEqual([40, 40, 47, 52, 40]);
    transport.setRepeat(false);
    vi.advanceTimersByTime(1000);
    expect(status).toHaveBeenLastCalledWith("idle");
    expect(position).toHaveBeenLastCalledWith(null);
  });

  it("ignores a preload completing after stop", async () => {
    let resolve!: (samples: never[]) => void;
    vi.mocked(prepareMidi).mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    const pending = transport.play([[60]], "piano", "chords");
    transport.stop();
    resolve([]);
    await pending;
    expect(events).toHaveLength(0);
    expect(status).toHaveBeenLastCalledWith("idle");
  });
});
