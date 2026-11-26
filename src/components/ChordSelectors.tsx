import { uiText } from "../uiText";
import { CHORD_TYPES, ROOTS, type Root } from "../music/chords";
import { chordQualityLabel, noteLabel, type ChordLanguage, type NotationMode } from "../music/notation";

export default function ChordSelectors({ root, type, notation, language, onRoot, onType }: {
  root: Root;
  type: string;
  notation: NotationMode;
  language: ChordLanguage;
  onRoot: (root: Root) => void;
  onType: (type: string) => void;
}) {
  const t = uiText(language);
  return (
    <>
      <label className="progression-field">{t.root}
        <select aria-label={t.root} value={root} onChange={(e) => onRoot(e.target.value as Root)}>
          {ROOTS.map((value) => <option key={value} value={value}>{noteLabel(value, notation)}</option>)}
        </select>
      </label>
      <label className="progression-field">{t.quality}
        <select aria-label={t.quality} value={type} onChange={(e) => onType(e.target.value)}>
          {CHORD_TYPES.map((value) => <option key={value} value={value}>{chordQualityLabel(value, language, true)}</option>)}
        </select>
      </label>
    </>
  );
}
