import { readLocal } from "./localStorage";
import type { Instrument } from "../audio/regions";
import type { Root } from "../music/chords";
import { loadChordLanguage, loadNotation, type ChordLanguage, type NotationMode } from "../music/notation";
import { BUILT_IN_PROGRESSIONS, loadProgressionLibrary, type ParsedChord, type ProgressionSettings, type SavedProgression } from "../music/progressions";
import { reduceHistory, type History, type HistoryAction } from "./history";

export interface Project extends ProgressionSettings {
  root: Root;
  type: string;
  instrument: Instrument;
  guideMode: boolean;
  notation: NotationMode;
  chordLang: ChordLanguage;
  library: SavedProgression[];
  selectedProgressionId: string;
}

export function loadProject(): Project {
  const bpm = Number(readLocal("acordia-progression-bpm"));
  const settings = {
    bpm: Number.isInteger(bpm) && bpm >= 30 && bpm <= 300 ? bpm : 100,
    playMode: readLocal("acordia-progression-mode") === "arpeggio" ? "arpeggio" : "chords",
    repeat: false,
  } satisfies Pick<Project, "bpm" | "playMode" | "repeat">;
  const library = loadProgressionLibrary().map((entry, index) =>
    index < BUILT_IN_PROGRESSIONS.length || entry.settings ? entry : { ...entry, settings });
  const savedId = readLocal("acordia-progression-selected") ?? "rock";
  return {
    root: "C",
    type: "major",
    instrument: "piano",
    guideMode: true,
    notation: loadNotation(),
    chordLang: loadChordLanguage(),
    library,
    selectedProgressionId: library.find((entry) => entry.id === savedId)?.id ?? library[0]?.id ?? "",
    ...settings,
  };
}

export function sameChords(a: ParsedChord[] | undefined, b: ParsedChord[] | undefined): boolean {
  return a === b || Boolean(a && b && a.length === b.length && a.every((chord, index) => {
    const other = b[index];
    return chord === other || (chord.root === other.root && chord.type === other.type
      && (chord.inversion ?? 0) === (other.inversion ?? 0)
      && (chord.octaveShift ?? 0) === (other.octaveShift ?? 0));
  }));
}

function sameProject(a: Project, b: Project): boolean {
  return a.root === b.root && a.type === b.type && a.instrument === b.instrument
    && a.guideMode === b.guideMode && a.notation === b.notation && a.chordLang === b.chordLang
    && a.selectedProgressionId === b.selectedProgressionId
    && a.bpm === b.bpm && a.playMode === b.playMode && a.repeat === b.repeat
    && (a.library === b.library || (a.library.length === b.library.length && a.library.every((entry, index) => {
      const other = b.library[index];
      return entry === other || (entry.id === other.id && entry.name === other.name && sameChords(entry.chords, other.chords)
        && entry.settings?.bpm === other.settings?.bpm
        && entry.settings?.playMode === other.settings?.playMode
        && entry.settings?.repeat === other.settings?.repeat);
    })));
}

export function projectHistory(history: History<Project>, action: HistoryAction<Project>) {
  return reduceHistory(history, action, sameProject);
}
