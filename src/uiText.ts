import type { ChordLanguage } from "./music/notation";

const es = {
  chordTab: "ACORDES", progressionTab: "PROGRESIONES", selectedChord: "ACORDE SELECCIONADO",
  progression: "Progresión", search: "Buscar progresión...", noResults: "No se encontraron progresiones",
  clearSearch: "Limpiar búsqueda", editor: "Editor de progresiones", sequence: "Secuencia de acordes",
  progressionStorageError: "No se pudieron guardar los cambios de la progresión en este navegador.",
  newProgression: "Nueva progresión", save: "Guardar progresión", delete: "Eliminar progresión",
  name: "Nombre",
  draft: "sin guardar",
  root: "Tónica", quality: "Especie", inversion: "Inversión", rootPosition: "Fundamental",
  register: "Registro", low: "Una octava abajo", standard: "Habitual", high: "Una octava arriba",
  position: "Posición del acorde", removeChord: "Eliminar acorde", addChord: "Agregar acorde",
  progressionPlayer: "Reproductor de progresión", chordPlayer: "Reproductor de acorde",
  playProgression: "Reproducir progresión", playChord: "Reproducir acorde", pause: "Pausar",
  resume: "Reanudar", stopProgression: "Detener progresión", stopChord: "Detener acorde",
  mode: "Modo", chords: "Acordes", arpeggio: "Nota por nota", repeat: "Repetir progresión",
  loading: "Cargando audio…", audioError: "No se pudo reproducir el audio.",
  notation: "Notación", notationTitle: "Notación de notas", both: "Ambas", american: "Anglosajona",
  latin: "Latina", language: "Idioma", spanish: "Español", english: "Inglés", guitar: "Guitarra",
  reset: "Restablecer", resetTitle: "Restablecer a C mayor", notes: "Notas", chordNotes: "Notas del acorde",
  guide: "Modo guía: Dedos activos", simple: "Modo simple: Dedos ocultos", guideTitle: "Mostrar u ocultar sugerencias de dedos",
  noFingering: "Sin digitación verificada", viewPiano: "Ver en piano", related: "Ver acorde relacionado",
  rightHand: "Sugerencia M.D. · posición fundamental", freePosition: "Posición libre (sin digitación convencional cerrada)",
  thumb: "pulgar", index: "índice", middle: "medio", ring: "anular", pinky: "meñique",
  history: "Historial de edición", undo: "Deshacer", redo: "Rehacer",
  count: (index: number, total: number) => `Progresión: Acorde ${index} de ${total}`,
  inversionNumber: (index: number) => `${index}.ª inversión`,
  confirmDelete: (name: string) => `¿Eliminar «${name}»?`,
  forChord: (chord: string) => `Sin digitación verificada para ${chord}.`,
  savedName: (name: string) => `${name} · copia`,
};

const en: typeof es = {
  chordTab: "CHORDS", progressionTab: "PROGRESSIONS", selectedChord: "SELECTED CHORD",
  progression: "Progression", search: "Search progressions...", noResults: "No progressions found",
  clearSearch: "Clear search", editor: "Progression editor", sequence: "Chord sequence",
  progressionStorageError: "Progression changes could not be saved in this browser.",
  newProgression: "New progression", save: "Save progression", delete: "Delete progression",
  name: "Name",
  draft: "unsaved",
  root: "Root", quality: "Quality", inversion: "Inversion", rootPosition: "Root position",
  register: "Register", low: "One octave down", standard: "Standard", high: "One octave up",
  position: "Chord position", removeChord: "Remove chord", addChord: "Add chord",
  progressionPlayer: "Progression player", chordPlayer: "Chord player",
  playProgression: "Play progression", playChord: "Play chord", pause: "Pause",
  resume: "Resume", stopProgression: "Stop progression", stopChord: "Stop chord",
  mode: "Mode", chords: "Chords", arpeggio: "Note by note", repeat: "Repeat progression",
  loading: "Loading audio…", audioError: "Audio playback failed.",
  notation: "Notation", notationTitle: "Note notation", both: "Both", american: "Letter names",
  latin: "Solfege", language: "Language", spanish: "Spanish", english: "English", guitar: "Guitar",
  reset: "Reset", resetTitle: "Reset to C major", notes: "Notes", chordNotes: "Chord notes",
  guide: "Guide mode: Fingering on", simple: "Simple mode: Fingering off", guideTitle: "Show or hide suggested fingering",
  noFingering: "No verified fingering", viewPiano: "View on piano", related: "View related chord",
  rightHand: "Suggested right hand · root position", freePosition: "Free position (no standard closed fingering)",
  thumb: "thumb", index: "index", middle: "middle", ring: "ring", pinky: "pinky",
  history: "Edit history", undo: "Undo", redo: "Redo",
  count: (index, total) => `Progression: Chord ${index} of ${total}`,
  inversionNumber: (index) => `${["", "First", "Second", "Third", "Fourth"][index] ?? index} inversion`,
  confirmDelete: (name) => `Delete “${name}”?`,
  forChord: (chord) => `No verified fingering for ${chord}.`,
  savedName: (name) => `${name} · copy`,
};

export function uiText(language: ChordLanguage) {
  return language === "en" ? en : es;
}

export function progressionName(id: string, name: string, language: ChordLanguage) {
  if (language === "en") {
    if (id === "cadence-2-5-1") return "ii–V–I Cadence";
    if (id === "ballad-50s") return "Ballad";
    if (id === "andalusian") return "Flamenco · Andalusian cadence";
  }
  return name;
}
