import { type Instrument, PIANO_RELEASE, GUITAR_RELEASE } from "./regions";
import { loadSampleForMidi } from "./loader";

export interface PlaybackOptions {
  strum?: boolean;
  strumDelay?: number;
  duration?: number;
  volume?: number;
}

export interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  startTime: number;
  endTime?: number;
}

let ctx: AudioContext | null = null;
let activeVoices: ActiveVoice[] = [];
let playRequest = 0;
const MAX_POLYPHONY = 32;

export function getContext(resume = true): AudioContext {
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error("Web Audio API no está disponible en este entorno");
    }
    ctx = new AudioCtx();
  }
  if (resume && ctx.state === "suspended") {
    ctx.resume().catch((err) => console.warn("AudioContext resume failed:", err));
  }
  return ctx;
}

export function setContext(customCtx: AudioContext | null): void {
  stop();
  ctx = customCtx;
}

export function getActiveVoices(): readonly ActiveVoice[] {
  return activeVoices;
}

export function stop(fadeTime = 0.04): void {
  playRequest++;
  if (!activeVoices.length) return;

  const currentCtx = ctx;
  const now = currentCtx ? currentCtx.currentTime : 0;

  for (const voice of activeVoices) {
    try {
      if (voice.startTime > now) {
        voice.source.stop(now);
        continue;
      }
      if (voice.endTime !== undefined && voice.endTime <= now + fadeTime) continue;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0.0001, now + fadeTime);
      voice.source.stop(now + fadeTime);
    } catch {
      // Source might have already ended
    }
  }

  activeVoices = [];
}

function enforcePolyphony(limit: number): void {
  while (activeVoices.length > limit) {
    const oldest = activeVoices.shift();
    if (oldest && ctx) {
      try {
        const now = ctx.currentTime;
        oldest.gain.gain.cancelScheduledValues(now);
        oldest.gain.gain.linearRampToValueAtTime(0.0001, now + 0.02);
        oldest.source.stop(now + 0.02);
      } catch {
        // already stopped
      }
    }
  }
}

type Sample = Awaited<ReturnType<typeof loadSampleForMidi>>;

export function prepareMidi(notes: number[], instrument: Instrument, context: AudioContext) {
  return Promise.all(notes.map((midi) => loadSampleForMidi(midi, instrument, context)));
}

export function scheduleSamples(
  context: AudioContext,
  samples: Sample[],
  instrument: Instrument,
  start: number,
  options: PlaybackOptions = {},
  transportEnd?: number,
  offset = 0,
) {
  const strum = options.strum ?? instrument === "guitar";
  const delay = options.strumDelay ?? (instrument === "guitar" ? 0.03 : 0);
  const release = instrument === "guitar" ? GUITAR_RELEASE : PIANO_RELEASE;
  const volume = options.volume ?? 0.35;
  const level = Math.min(volume, (volume * 1.5) / Math.sqrt(samples.length));

  const voices = samples.map(({ buffer, playbackRate }, index) => {
    const sampleOffset = offset * playbackRate;
    if (sampleOffset > 0 && sampleOffset >= buffer.duration) return undefined;
    enforcePolyphony(MAX_POLYPHONY - 1);
    const source = context.createBufferSource();
    const gain = context.createGain();
    const startTime = start + (strum ? index * delay : 0);
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    gain.gain.setValueAtTime(0.0001, startTime);
    const attackEnd = transportEnd === undefined
      ? startTime + 0.005
      : Math.min(startTime + 0.005, (startTime + transportEnd) / 2);
    gain.gain.linearRampToValueAtTime(level, attackEnd);
    source.connect(gain);
    gain.connect(context.destination);

    const voice: ActiveVoice = { source, gain, startTime };
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      activeVoices = activeVoices.filter((active) => active !== voice);
    };
    activeVoices.push(voice);
    if (sampleOffset > 0) source.start(startTime, sampleOffset);
    else source.start(startTime);
    if (options.duration && options.duration > 0) {
      const end = startTime + options.duration;
      gain.gain.setValueAtTime(level, end);
      gain.gain.exponentialRampToValueAtTime(0.0001, end + release);
      source.stop(end + release);
    }
    return voice;
  }).filter((voice) => voice !== undefined);

  let previousEnd = Infinity;
  function endAt(time: number) {
    for (const voice of voices) {
      const { gain, source, startTime } = voice;
      const fade = Math.max(Math.min(startTime + 0.005, (startTime + time) / 2), time - 0.015);
      const now = context.currentTime;
      if (previousEnd <= now) continue;
      const cancelFrom = Math.min(fade, previousEnd - 0.015);
      if (cancelFrom < now) {
        gain.gain.cancelAndHoldAtTime(now);
        gain.gain.setValueAtTime(level, Math.min(fade, now + 0.005));
      } else {
        gain.gain.cancelScheduledValues(cancelFrom);
        gain.gain.setValueAtTime(level, fade);
      }
      gain.gain.linearRampToValueAtTime(0.0001, time);
      source.stop(time);
      voice.endTime = time;
    }
    previousEnd = time;
  }

  if (transportEnd !== undefined) endAt(transportEnd);
  return {
    endAt,
    cancel() {
      for (const { source } of voices) source.stop(context.currentTime);
      activeVoices = activeVoices.filter((voice) => !voices.includes(voice));
    },
  };
}

export async function playMidi(
  notes: number[],
  instrument: Instrument = "piano",
  options: PlaybackOptions = {},
): Promise<void> {
  if (!notes.length) return;
  stop();
  const request = playRequest;
  const context = getContext();
  try {
    const samples = await prepareMidi(notes, instrument, context);
    if (request === playRequest) {
      scheduleSamples(context, samples, instrument, context.currentTime, options);
    }
  } catch (error) {
    if (request !== playRequest) return;
    stop();
    throw error;
  }
}
