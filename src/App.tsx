import { useState, useEffect, useMemo, useRef, useReducer, useLayoutEffect, useCallback } from "react";
import { chordNotes, chordMidi, type Root } from "./music/chords";
import { Note } from "tonal";
import ProgressionPicker from "./components/ProgressionPicker";
import TransportButton from "./components/TransportButton";
import { progressionName, uiText } from "./uiText";
import ChordSelectors from "./components/ChordSelectors";
import { ProgressionPlayer, type ProgressionMode, type TransportStatus } from "./audio/progressionPlayer";
import { playMidi } from "./audio/player";
import PianoKeyboard from "./components/PianoKeyboard";
import GuitarDiagram from "./components/GuitarDiagram";
import { VOICINGS } from "./music/guitar";
import "./styles/tokens.css";
import {
  noteLabel,
  chordQualityLabel,
  formatChordTitle,
  type NotationMode,
  type ChordLanguage,
} from "./music/notation";
import {
  PROGRESSION_PRESETS,
  BUILT_IN_PROGRESSIONS,
  SAVED_PROGRESSION_KEY,
  progressionChordSymbol,
  progressionChordToken,
  progressionVoicing,
  type ParsedChord,
  type ProgressionSettings,
  type SavedProgression,
} from "./music/progressions";

import { createHistory, type HistoryAction } from "./editor/history";
import { loadProject, projectHistory, sameChords, type Project } from "./editor/project";
import { writeLocal } from "./editor/localStorage";
import { historyShortcut } from "./editor/shortcuts";

const emptyChords: ParsedChord[] = [];
const newProgressionId = () => crypto.getRandomValues(new Uint32Array(4)).join("-");

export default function App() {
  // Navigation mode
  const [appMode, setAppMode] = useState<"chord" | "progression">("chord");

  const [history, dispatch] = useReducer(projectHistory, undefined, () => createHistory(loadProject()));
  const project = history.present;
  const { root, type, instrument, guideMode, notation, chordLang, library, selectedProgressionId } = project;
  const t = uiText(chordLang);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [selection, setSelection] = useState({ revision: history, index: 0 });
  if (selection.revision !== history) {
    setSelection({ revision: history, index: history.location?.index ?? selection.index });
  }
  const editGroup = useRef<symbol | undefined>(undefined);
  const [bpmDraft, setBpmDraft] = useState<{ text: string; value: number } | null>(null);
  const [status, setStatus] = useState<TransportStatus>("idle");
  const [playing, setPlaying] = useState<{ index: number; note: number | null } | null>(null);
  const [player] = useState(() => new ProgressionPlayer(setStatus, setPlaying, setPlaybackError));

  const [storageError, setStorageError] = useState(false);
  const savedLibrary = useRef(library);
  const savedSelection = useRef(selectedProgressionId);

  useEffect(() => () => player.stop(), [player]);
  useEffect(() => {
    writeLocal("acordia-notation", notation);
  }, [notation]);
  useEffect(() => {
    writeLocal("acordia-chord-lang", chordLang);
    document.documentElement.lang = chordLang;
  }, [chordLang]);
  useEffect(() => {
    writeLocal("acordia-progression-bpm", String(project.bpm));
    writeLocal("acordia-progression-mode", project.playMode);
  }, [project.bpm, project.playMode]);

  useEffect(() => {
    let saved = true;
    if (library !== savedLibrary.current) {
      saved = writeLocal(SAVED_PROGRESSION_KEY, JSON.stringify(library.slice(BUILT_IN_PROGRESSIONS.length)));
      if (saved) savedLibrary.current = library;
    }
    if (saved && selectedProgressionId !== savedSelection.current) {
      saved = writeLocal("acordia-progression-selected", selectedProgressionId);
      if (saved) savedSelection.current = selectedProgressionId;
    }
    setStorageError(!saved);
  }, [library, selectedProgressionId]);

  const progression = useMemo(() => library.find((entry) => entry.id === selectedProgressionId), [library, selectedProgressionId]);
  const progressionChords = progression?.chords ?? emptyChords;
  const template = BUILT_IN_PROGRESSIONS.find(({ id }) => id === progression?.id);
  const { bpm, playMode, repeat } = progression?.settings ?? project;
  const shownName = progression && template?.name === progression.name
    ? progressionName(progression.id, progression.name, chordLang) : progression?.name ?? "";
  const progressionIndex = Math.min(selection.index, Math.max(0, progressionChords.length - 1));
  const previousAudio = useRef({ project, progression, bpm, playMode, repeat });
  useLayoutEffect(() => {
    const previous = previousAudio.current;
    previousAudio.current = { project, progression, bpm, playMode, repeat };
    if (previous.project.instrument !== instrument || previous.playMode !== playMode
      || (appMode === "chord" && (previous.project.root !== root || previous.project.type !== type))
      || (appMode === "progression" && (previous.progression?.id !== progression?.id
        || previous.progression?.chords !== progression?.chords))) player.stop();
    if (previous.bpm !== bpm) player.setTempo(bpm);
    if (previous.repeat !== repeat) player.setRepeat(repeat);
  }, [project, progression, appMode, instrument, playMode, root, type, bpm, repeat, player]);

  const applyHistory = useCallback((action: "undo" | "redo") => {
    setBpmDraft(null);
    dispatch({ type: action });
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const action = historyShortcut(event);
      if (!action) return;
      const available = action === "undo" ? history.past.length : history.future.length;
      if (!available) return;
      event.preventDefault();
      applyHistory(action);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applyHistory, history.past.length, history.future.length]);

  function edit(update: (state: Project) => Project, options?: Pick<Extract<HistoryAction<Project>, { type: "edit" }>, "group" | "location">) {
    dispatch({ type: "edit", update, ...options });
  }

  function setting<K extends keyof Project>(key: K, value: Project[K], group?: symbol) {
    edit((state) => ({ ...state, [key]: value }), { group });
  }

  function here() {
    return { id: progression?.id ?? "", index: progressionIndex };
  }

  const beginGroup = () => { editGroup.current = Symbol(); };
  const endGroup = () => { editGroup.current = undefined; };
  const editedChord = progressionChords[progressionIndex];
  const inversionOptions = useMemo(() => editedChord ? chordMidi(editedChord.root, editedChord.type) : [], [editedChord]);
  const progressionOptions = useMemo(() => library.map((entry) => {
    const preset = PROGRESSION_PRESETS.find(({ id }) => id === entry.id);
    const name = preset ? progressionName(entry.id, entry.name, chordLang) : entry.name.trim() || t.newProgression;
    return { id: entry.id, name, description: preset?.description };
  }), [library, chordLang, t]);
  const visibleIndex = playing?.index ?? progressionIndex;
  const activeChord = appMode === "progression" ? progressionChords[visibleIndex] : undefined;
  const activeRoot = activeChord?.root ?? root;
  const activeType = activeChord?.type ?? type;
  const notes = useMemo(() => chordNotes(activeRoot, activeType), [activeRoot, activeType]);
  const voicing = useMemo(() => progressionVoicing(activeChord ?? { root, type, raw: "" }, instrument),
    [activeChord, root, type, instrument]);
  const { pitches, frets } = voicing;

  const handleInstrumentChange = (instrument: Project["instrument"]) => setting("instrument", instrument);

  const handlePlayChord = async () => {
    player.stop();
    setPlaybackError(null);
    try {
      if (instrument === "guitar") await playMidi(pitches, instrument, { strum: true, strumDelay: 0.032 });
      else await playMidi(pitches, instrument);
    } catch (err) {
      setPlaybackError(err instanceof Error ? err.message : "Error al reproducir audio");
    }
  };

  function selectProgression(id: string) {
    setBpmDraft(null);
    setPlaybackError(null);
    edit((state) => ({ ...state, selectedProgressionId: id }),
      { location: { before: here(), after: { id, index: 0 } } });
  }

  function updateProgression(changes: Partial<Pick<SavedProgression, "name" | "chords">>, index: number, group?: symbol) {
    if (!progression) return;
    const id = template ? newProgressionId() : progression.id;
    const entry = {
      ...progression,
      id,
      name: template ? t.savedName(shownName) : progression.name,
      settings: { bpm, playMode, repeat },
      ...changes,
    };
    edit((state) => ({
      ...state,
      selectedProgressionId: id,
      library: template ? [...state.library, entry] : state.library.map((item) => item.id === id ? entry : item),
    }), { group, location: { before: here(), after: { id, index } } });
  }

  function updateChords(chords: ParsedChord[], index: number) {
    if (sameChords(chords, progression?.chords)) return;
    setPlaybackError(null);
    updateProgression({ chords }, index);
  }

  function setProgressionSetting<K extends keyof ProgressionSettings>(key: K, value: ProgressionSettings[K], group?: symbol) {
    if (!progression || template) {
      edit((state) => ({ ...state, [key]: value }), { group });
      return;
    }
    const settings = { bpm, playMode, repeat };
    if (settings[key] === value) return;
    edit((state) => ({
      ...state,
      library: state.library.map((entry) => entry.id === progression.id
        ? { ...entry, settings: { ...settings, ...entry.settings, [key]: value } } : entry),
    }), { group });
  }

  function editChord(chord: ParsedChord) {
    updateChords(progressionChords.map((item, index) => index === progressionIndex
      ? { ...chord, raw: progressionChordToken(chord) } : item), progressionIndex);
  }

  function moveChord(target: number) {
    const chords = [...progressionChords];
    const [chord] = chords.splice(progressionIndex, 1);
    chords.splice(target, 0, chord);
    updateChords(chords, target);
  }

  const selectChord = useCallback((index: number) => {
    player.stop();
    setSelection((current) => ({ ...current, index }));
  }, [player]);

  function createProgression() {
    const id = newProgressionId();
    edit((state) => ({
      ...state, selectedProgressionId: id,
      library: [...state.library, { id, name: "", chords: [], settings: { bpm, playMode, repeat } }],
    }), { location: { before: here(), after: { id, index: 0 } } });
  }

  function deleteProgression() {
    if (!progression || template || !window.confirm(t.confirmDelete(shownName || t.newProgression))) return;
    const id = BUILT_IN_PROGRESSIONS[0].id;
    edit((state) => ({
      ...state, selectedProgressionId: id,
      library: state.library.filter((item) => item.id !== progression.id),
    }), { location: { before: here(), after: { id, index: 0 } } });
  }

  function playProgression() {
    setPlaybackError(null);
    player.setTempo(bpm);
    player.setRepeat(repeat);
    const voicings = new Map<string, number[]>();
    const sequence = progressionChords.map((chord) => {
      const key = [chord.root, chord.type, chord.inversion ?? 0, chord.octaveShift ?? 0].join("/");
      let notes = voicings.get(key);
      if (!notes) {
        notes = progressionVoicing(chord, instrument).pitches;
        // Arpeggios follow pitch order. Keep doubled strings at their actual octave.
        if (playMode === "arpeggio") notes = [...notes].sort((a, b) => a - b);
        voicings.set(key, notes);
      }
      return notes;
    });
    void player.play(sequence, instrument, playMode);
  }

  const handleResetChord = () => {
    edit((state) => ({ ...state, root: "C", type: "major" }));
    setPlaybackError(null);
  };

  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const current = row?.querySelector<HTMLButtonElement>('[aria-current="step"]')
      ?? row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!row || !current) return;
    const bounds = row.getBoundingClientRect();
    const target = current.getBoundingClientRect();
    if (target.left < bounds.left) row.scrollLeft += target.left - bounds.left - 4;
    else if (target.right > bounds.right) row.scrollLeft += target.right - bounds.right + 4;
  }, [visibleIndex, playing?.index, appMode, progression?.id]);

  const sequence = useMemo(() => progressionChords.map((chord, index) => (
    <button type="button" key={index} aria-pressed={index === progressionIndex}
      aria-current={index === playing?.index ? "step" : undefined} onClick={() => selectChord(index)}>
      {index + 1}. {noteLabel(chord.root, notation)} {chordQualityLabel(chord.type, chordLang, true)}
      {chord.inversion ? ` / ${noteLabel(progressionChordSymbol(chord).split("/")[1], notation)}` : ""}
    </button>
  )), [progressionChords, progressionIndex, playing?.index, selectChord, notation, chordLang]);

  return (
    <main style={{ minHeight: "100vh", padding: "20px 16px 40px", display: "flex", flexDirection: "column", gap: 18 }}>
      {/* HEADER */}
      <header
        className="glass"
        style={{
          padding: "16px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: "-0.5px" }}>ACORDIA</h1>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {/* Instrument Toggle */}
          <div style={{ display: "inline-flex", background: "rgba(0,0,0,0.25)", padding: 3, borderRadius: 10, border: "1px solid var(--border)" }}>
            <button
              onClick={() => handleInstrumentChange("piano")}
              aria-pressed={instrument === "piano"}
              style={{ padding: "6px 14px", border: "none", background: instrument === "piano" ? "var(--surface-active)" : "transparent" }}
            >
              Piano
            </button>
            <button
              onClick={() => handleInstrumentChange("guitar")}
              aria-pressed={instrument === "guitar"}
              style={{ padding: "6px 14px", border: "none", background: instrument === "guitar" ? "var(--surface-active)" : "transparent" }}
            >
              {t.guitar}
            </button>
          </div>

          <div className="header-preferences">
            <label className="preference">{t.notation}
            <select
              value={notation}
              onChange={(e) => setting("notation", e.target.value as NotationMode)}
              aria-label={t.notation}
              title={t.notationTitle}
            >
              <option value="both">{t.both}</option>
              <option value="american">{t.american}</option>
              <option value="latin">{t.latin}</option>
            </select>
            </label>

            <label className="preference">{t.language}
            <select
              value={chordLang}
              onChange={(e) => setting("chordLang", e.target.value as ChordLanguage)}
              aria-label={t.language}
            >
              <option value="es">{t.spanish}</option>
              <option value="en">{t.english}</option>
            </select>
            </label>
          </div>
        </div>
      </header>

      {/* MODE TABS */}
      <nav className="editor-toolbar">
        <button
          className={appMode === "chord" ? "active" : ""}
          aria-pressed={appMode === "chord"}
          onClick={() => {
            player.stop();
            setAppMode("chord");
          }}
          style={{ padding: "8px 18px", borderRadius: 10 }}
        >
          {t.chordTab}
        </button>
        <button
          className={appMode === "progression" ? "active" : ""}
          aria-pressed={appMode === "progression"}
          onClick={() => {
            player.stop();
            setAppMode("progression");
          }}
          style={{ padding: "8px 18px", borderRadius: 10 }}
        >
          {t.progressionTab}
        </button>
        <details className="editor-history">
          <summary aria-label={t.history} title={t.history}>⋯</summary>
          <div>
            <button disabled={!history.past.length} onClick={() => applyHistory("undo")}>{t.undo}</button>
            <button disabled={!history.future.length} onClick={() => applyHistory("redo")}>{t.redo}</button>
          </div>
        </details>
      </nav>

      {/* CHORD EXPLORER CONTROLS (when appMode === 'chord') */}
      {appMode === "chord" && (
        <section className="glass" style={{ padding: "18px 20px", display: "grid", gap: 16 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <ChordSelectors root={root} type={type} notation={notation} language={chordLang} onRoot={(value: Root) => setting("root", value)} onType={(value) => setting("type", value)} />
            </div>

            <button onClick={handleResetChord} style={{ fontSize: 12, padding: "6px 12px", opacity: 0.8 }} title={t.resetTitle}>
              {t.reset}
            </button>
          </div>
        </section>
      )}

      {appMode === "progression" && (
        <section className="glass progression-panel" aria-label={t.editor}>
          <div className="progression-count" data-testid="progression-count">
            {t.count(progressionChords.length ? visibleIndex + 1 : 0, progressionChords.length)}
          </div>
          <div className="progression-row">
            <ProgressionPicker options={progressionOptions} selectedId={selectedProgressionId} onSelect={selectProgression} language={chordLang} />
            <button onClick={createProgression}>{t.newProgression}</button>
          </div>
          {progression && (
            <div className="progression-row">
              <label className="progression-field">{t.name}
                <input type="text" value={shownName} onFocus={beginGroup} onBlur={endGroup} onChange={(e) => {
                  const name = e.target.value;
                  if (name !== shownName) updateProgression({ name }, progressionIndex, editGroup.current);
                }} />
              </label>
              {template
                ? <button onClick={() => updateProgression({}, progressionIndex)}>{t.save}</button>
                : <button onClick={deleteProgression}>{t.delete}</button>}
            </div>
          )}
          {storageError && <small className="progression-storage-error" role="status">{t.progressionStorageError}</small>}
          {sequence.length > 0 && (
            <div ref={strip} className="progression-sequence" role="group" aria-label={t.sequence}>{sequence}</div>
          )}
          {progression && (
            <div className="progression-row">
              {editedChord && (
                <>
                  <ChordSelectors root={editedChord.root} type={editedChord.type} notation={notation} language={chordLang}
                    onRoot={(root) => editChord({ ...editedChord, root })}
                    onType={(type) => editChord({ ...editedChord, type, inversion: 0 })} />
                  <label className="progression-field">{t.inversion}
                    <select aria-label={t.inversion} value={editedChord.inversion ?? 0} onChange={(e) => editChord({ ...editedChord, inversion: Number(e.target.value) })}>
                      {inversionOptions.map((midi, index) => (
                        <option key={midi} value={index}>{index === 0 ? t.rootPosition : t.inversionNumber(index)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="progression-field">{t.register}
                    <select aria-label={t.register} value={editedChord.octaveShift ?? 0} onChange={(e) => editChord({ ...editedChord, octaveShift: Number(e.target.value) })}>
                      <option value={-1}>{t.low}</option>
                      <option value={0}>{t.standard}</option>
                      <option value={1}>{t.high}</option>
                    </select>
                  </label>
                  {progressionChords.length > 1 && (
                    <label className="progression-field">{t.position}
                      <select aria-label={t.position} value={progressionIndex} onChange={(e) => moveChord(Number(e.target.value))}>
                        {progressionChords.map((_, index) => <option key={index} value={index}>{index + 1}</option>)}
                      </select>
                    </label>
                  )}
                  <button onClick={() => updateChords(progressionChords.filter((_, index) => index !== progressionIndex), progressionIndex)}>{t.removeChord}</button>
                </>
              )}
              <button onClick={() => updateChords([...progressionChords, { root: "C", type: "major", raw: "C" }], progressionChords.length)}>{t.addChord}</button>
            </div>
          )}
          <div className="progression-row progression-transport" role="group" aria-label={t.progressionPlayer}>
            <TransportButton icon="play" label={t.playProgression} disabled={!progressionChords.length || status !== "idle"} onClick={playProgression} />
            <TransportButton icon={status === "paused" ? "play" : "pause"} label={status === "paused" ? t.resume : t.pause}
              disabled={status !== "playing" && status !== "paused"} onClick={() => status === "paused" ? player.resume() : player.pause()} />
            <TransportButton icon="stop" label={t.stopProgression} disabled={status === "idle"} onClick={() => player.stop()} />
            <label className="progression-field">BPM
              <input type="number" min={30} max={300} value={bpmDraft?.value === bpm ? bpmDraft.text : bpm}
                onFocus={beginGroup}
                onBlur={() => { endGroup(); setBpmDraft(null); }}
                onChange={(e) => {
                  const value = e.target.valueAsNumber;
                  const valid = Number.isInteger(value) && value >= 30 && value <= 300;
                  setBpmDraft({ text: e.target.value, value: valid ? value : bpm });
                  if (valid) setProgressionSetting("bpm", value, editGroup.current);
                }} />
            </label>
            <label className="progression-field">{t.mode}
              <select aria-label={t.mode} value={playMode} onChange={(e) => {
                setProgressionSetting("playMode", e.target.value as ProgressionMode);
              }}>
                <option value="chords">{t.chords}</option>
                <option value="arpeggio">{t.arpeggio}</option>
              </select>
            </label>
            <label className="progression-field">
              <input type="checkbox" checked={repeat} onChange={(e) => {
                setProgressionSetting("repeat", e.target.checked);
              }} />
              {t.repeat}
            </label>
            {status === "loading" && <span role="status">{t.loading}</span>}
          </div>
        </section>
      )}

      {/* UNIFIED VISUALIZER & PLAYBACK CARD */}
      <section hidden={appMode === "progression" && progressionChords.length === 0} className="glass" style={{ padding: "24px 20px", display: appMode === "progression" && progressionChords.length === 0 ? "none" : "grid", gap: 18 }}>
        {/* Chord Title & Notes */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12, borderBottom: "1px solid var(--border)", paddingBottom: 16 }}>
          <div>
            <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "1px", color: "var(--accent)", fontWeight: 600, marginBottom: 4 }}>
              {t.selectedChord}
            </div>
            <h2 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>
              {formatChordTitle(activeRoot, activeType, notation, chordLang)}
              {activeChord?.inversion ? ` / ${noteLabel(progressionChordSymbol(activeChord).split("/")[1], notation)}` : ""}
            </h2>
          </div>

          {/* Note Chips */}
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)", marginRight: 4 }}>{t.notes}</span>
            {notes.map((n) => (
              <span
                key={n}
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid var(--border)",
                  borderRadius: 6,
                  padding: "4px 8px",
                  fontSize: 12,
                  fontFamily: "monospace",
                  fontWeight: 600,
                }}
              >
                {noteLabel(n, notation)}
              </span>
            ))}
          </div>
        </div>

        {/* Playback Controls & Mode Options */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div className="progression-row" role="group" aria-label={t.chordPlayer}>
            <TransportButton icon="play" label={t.playChord} onClick={handlePlayChord} />
            <TransportButton icon="stop" label={t.stopChord} disabled={status !== "idle"} onClick={() => player.stop()} />

            {playbackError && (
              <span role="alert" style={{ color: "var(--danger)", fontSize: 12, marginLeft: 8 }}>
                {t.audioError}
              </span>
            )}
          </div>

          {(
            <button
              onClick={() => setting("guideMode", !guideMode)}
              aria-pressed={guideMode}
              style={{ fontSize: 12, padding: "6px 12px" }}
              title={t.guideTitle}
            >
              {guideMode ? t.guide : t.simple}
            </button>
          )}
        </div>

        {/* Visualizer Container (Piano or Guitar) */}
        <div
          className="glass-card"
          style={{
            padding: "24px 16px",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            minHeight: 250,
            overflowX: "auto",
          }}
        >
          {instrument === "piano" ? (
            <PianoKeyboard
              root={activeRoot}
              type={activeType}
              notation={notation}
              guideMode={guideMode}
              language={chordLang}
              pitches={pitches}
              playingNote={playing?.note}
              alternatePosition={Boolean(activeChord?.inversion)}
            />
          ) : frets ? (
            <GuitarDiagram root={activeRoot} type={activeType} notation={notation} guideMode={guideMode} playingNote={playing?.note} language={chordLang} />
          ) : (
            <div style={{ textAlign: "center", padding: "16px 20px", maxWidth: 420 }}>
              <p style={{ margin: "0 0 8px 0", fontSize: 15, fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>
                {t.forChord(`${noteLabel(activeRoot, notation)} ${chordQualityLabel(activeType, chordLang, true)}`)}
              </p>
              <p style={{ margin: "0 0 16px 0", fontSize: 13, color: "var(--text-muted)" }}>
                {t.chordNotes} {pitches.map((midi) => (
                  <span data-playing-midi={playing?.note === midi ? midi : undefined} className={playing?.note === midi ? "playing-pitch" : undefined} key={midi}>
                    {noteLabel(Note.pitchClass(Note.fromMidi(midi)), notation)}{Math.floor(midi / 12) - 1}{" "}
                  </span>
                ))}
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <button onClick={() => handleInstrumentChange("piano")}>{t.viewPiano}</button>
                {appMode === "chord" && VOICINGS[`${activeRoot} major`] && activeType !== "major" && (
                  <button
                    onClick={() => {
                      if (appMode === "chord") setting("type", "major");
                    }}
                  >
                    {t.related} · {noteLabel(activeRoot, notation)} {chordQualityLabel("major", chordLang)}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
