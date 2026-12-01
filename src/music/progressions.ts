import { readLocal } from "../editor/localStorage";
import type { ProgressionMode } from "../audio/progressionPlayer";
import { type Root, ROOTS, CHORD_TYPES, chordMidi } from "./chords";
import { Note } from "tonal";
import { VOICINGS, guitarVoicingKey, voicingPitches } from "./guitar";
import type { Instrument } from "../audio/regions";

export interface ParsedChord {
  root: Root;
  type: string;
  raw: string;
  inversion?: number;
  octaveShift?: number;
}

export interface ProgressionPreset {
  id: string;
  name: string;
  description: string;
  chordStrings: string[];
}

export const PROGRESSION_PRESETS: readonly ProgressionPreset[] = [
  {
    id: "rock",
    name: "Rock",
    description: "Em – Am – B7 – Em",
    chordStrings: ["Em", "Am", "B7", "Em"],
  },
  {
    id: "pop-4-chords",
    name: "Pop",
    description: "C – G – Am – F",
    chordStrings: ["C", "G", "Am", "F"],
  },
  {
    id: "cadence-2-5-1",
    name: "Cadencia ii–V–I",
    description: "Dm – G – C",
    chordStrings: ["Dm", "G", "C"],
  },
  {
    id: "blues-rock",
    name: "Blues",
    description: "E – A – B7 – E",
    chordStrings: ["E", "A", "B7", "E"],
  },
  {
    id: "ballad-50s",
    name: "Balada",
    description: "C – Am – F – G",
    chordStrings: ["C", "Am", "F", "G"],
  },
  {
    id: "andalusian",
    name: "Flamenco · cadencia andaluza",
    description: "Am – G – F – E",
    chordStrings: ["Am", "G", "F", "E"],
  },
] as const;

export function parseChordToken(token: string): ParsedChord | null {
  const clean = token.trim();
  if (!clean) return null;

  // Match root note: C, C#, Db, D, D#, Eb, etc.
  const register = clean.match(/@([+-]1)$/);
  const chordText = register ? clean.slice(0, -register[0].length) : clean;
  const [symbol, bass, ...extra] = chordText.split("/");
  if (extra.length || bass === "") return null;
  const match = symbol.match(/^([A-G][#b]?)(.*)$/i);
  if (!match) return null;

  let rootRaw = match[1].toUpperCase();
  // Normalize flats to sharps where needed (Db -> C#, Eb -> D#, etc.)
  const flatToSharp: Record<string, string> = {
    DB: "C#",
    EB: "D#",
    GB: "F#",
    AB: "G#",
    BB: "A#",
  };
  if (flatToSharp[rootRaw]) {
    rootRaw = flatToSharp[rootRaw];
  }

  const root = ROOTS.find((r) => r.toUpperCase() === rootRaw);
  if (!root) return null;

  const suffix = match[2].trim();
  const qualRaw = suffix === "M" ? "major" : suffix === "M7" ? "maj7" : suffix.toLowerCase();

  let type: string = "major";
  if (!qualRaw || qualRaw === "m" || qualRaw === "min" || qualRaw === "minor" || qualRaw === "-") {
    type = qualRaw ? "minor" : "major";
  } else if (qualRaw === "7" || qualRaw === "dom7") {
    type = "7";
  } else if (qualRaw === "maj7" || qualRaw === "m7" || qualRaw === "sus2" || qualRaw === "sus4" || qualRaw === "dim" || qualRaw === "aug" || qualRaw === "5") {
    type = qualRaw;
  } else if (qualRaw === "major" || qualRaw === "maj") {
    type = "major";
  } else {
    // Check if it matches any CHORD_TYPES directly
    const found = CHORD_TYPES.find((t) => t.toLowerCase() === qualRaw);
    if (found) {
      type = found;
    } else {
      return null;
    }
  }

  const chord: ParsedChord = { root, type, raw: clean };
  if (register) chord.octaveShift = Number(register[1]);
  if (bass) {
    const chroma = Note.chroma(bass);
    const inversion = chordMidi(root, type).findIndex((midi) => midi % 12 === chroma);
    if (inversion < 0) return null;
    chord.inversion = inversion;
  }
  return chord;
}

export function parseProgression(input: string): ParsedChord[] {
  if (!input.trim()) return [];
  // A spaced slash separates chords. An attached slash specifies the bass.
  const tokens = input.split(/(?<!@)[-–—→,|\s]+|\/\s+/).filter(Boolean);
  const result: ParsedChord[] = [];
  for (const token of tokens) {
    const parsed = parseChordToken(token);
    if (!parsed) return [];
    result.push(parsed);
  }
  return result;
}

export function progressionVoicing(chord: ParsedChord, instrument: Instrument) {
  const { root, type, inversion = 0, octaveShift = 0 } = chord;
  const guitar = instrument === "guitar";
  const frets = guitar && !inversion && !octaveShift ? VOICINGS[guitarVoicingKey(root, type)] : undefined;
  const pitches = frets
    ? voicingPitches(frets)
    : chordMidi(root, type, (guitar ? 3 : 4) + octaveShift);
  if (inversion > 0 && inversion < pitches.length) {
    const upper = pitches.slice(inversion);
    for (const pitch of pitches.slice(0, inversion)) {
      let raised = pitch;
      while (raised <= upper[upper.length - 1]) raised += 12;
      upper.push(raised);
    }
    return { pitches: upper, frets };
  }
  return { pitches, frets };
}

export interface ProgressionSettings {
  bpm: number;
  playMode: ProgressionMode;
  repeat: boolean;
}

export interface SavedProgression {
  id: string;
  name: string;
  chords: ParsedChord[];
  settings?: ProgressionSettings;
}

export const SAVED_PROGRESSION_KEY = "acordia-saved-progressions";
export const BUILT_IN_PROGRESSIONS: readonly SavedProgression[] = [
  ...PROGRESSION_PRESETS.map(({ id, name, chordStrings }) => ({
    id, name, chords: parseProgression(chordStrings.join(" - ")),
  })),
];

function decodeProgression(value: unknown): SavedProgression | undefined {
  if (!value || typeof value !== "object") return;
  const { id, name, chords, settings } = value as Partial<SavedProgression>;
  if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !Array.isArray(chords)) return;
  const decoded: ParsedChord[] = [];
  for (const chord of chords) {
    if (!ROOTS.includes(chord?.root) || !CHORD_TYPES.some((type) => type === chord.type)) return;
    const { root, type, raw, inversion, octaveShift } = chord;
    if (inversion !== undefined && (!Number.isInteger(inversion) || inversion < 0
      || inversion >= chordMidi(root, type).length)) return;
    if (octaveShift !== undefined && ![-1, 0, 1].includes(octaveShift)) return;
    const musicalChord = { root, type, inversion, octaveShift };
    decoded.push({ ...musicalChord, raw: typeof raw === "string" ? raw : progressionChordToken({ ...musicalChord, raw: "" }) });
  }
  const entry: SavedProgression = { id, name, chords: decoded };
  if (settings && Number.isInteger(settings.bpm) && settings.bpm >= 30 && settings.bpm <= 300
    && (settings.playMode === "chords" || settings.playMode === "arpeggio") && typeof settings.repeat === "boolean") {
    entry.settings = { bpm: settings.bpm, playMode: settings.playMode, repeat: settings.repeat };
  }
  return entry;
}

function decodeProgressions(source: string | null): SavedProgression[] | undefined {
  if (source === null) return;
  try {
    const parsed: unknown = JSON.parse(source);
    if (!Array.isArray(parsed)) return;
    const entries = new Map<string, SavedProgression>();
    for (const value of parsed) {
      const entry = decodeProgression(value);
      if (entry && !entries.has(entry.id)) entries.set(entry.id, entry);
    }
    return [...entries.values()];
  } catch {
    // Leave unreadable data in storage until the user edits the library.
  }
}

export function loadProgressionLibrary(): SavedProgression[] {
  const saved = decodeProgressions(readLocal(SAVED_PROGRESSION_KEY));
  const entries = saved ?? decodeProgressions(readLocal("acordia-progressions")) ?? [];

  const usedIds = new Set([...BUILT_IN_PROGRESSIONS, ...entries].map(({ id }) => id));
  const owned = entries.flatMap((entry) => {
    const preset = BUILT_IN_PROGRESSIONS.find(({ id }) => id === entry.id);
    // Preserve an edited legacy text slot as a saved copy while retiring the default slot.
    const legacyCustom = !saved && entry.id === "custom";
    if (!preset && !legacyCustom) return [entry];
    if (saved) return [];
    const original = preset ?? { name: "Personalizada", chords: BUILT_IN_PROGRESSIONS[0].chords };
    const names = legacyCustom ? [original.name, "Personalizada (escribir...)"] : [original.name];
    if (names.includes(entry.name) && original.chords.map(progressionChordToken).join("|")
      === entry.chords.map(progressionChordToken).join("|")) return [];
    let id = `legacy-${entry.id}`;
    while (usedIds.has(id)) id = `legacy-${id}`;
    usedIds.add(id);
    return [{ ...entry, id, name: names.includes(entry.name) ? `${original.name} · copia` : entry.name }];
  });
  return [...BUILT_IN_PROGRESSIONS, ...owned];
}

export function progressionChordToken(chord: ParsedChord) {
  const shift = chord.octaveShift;
  return progressionChordSymbol(chord) + (shift ? `@${shift > 0 ? "+" : ""}${shift}` : "");
}

export function progressionChordSymbol(chord: ParsedChord) {
  const suffix = chord.type === "major" ? "" : chord.type === "minor" ? "m" : chord.type;
  const bass = chord.inversion ? chordMidi(chord.root, chord.type)[chord.inversion] : undefined;
  return chord.root + suffix + (bass === undefined ? "" : "/" + ROOTS[bass % 12]);
}
