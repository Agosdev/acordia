export type EditLocation = { id: string; index: number };

type Edit<T> = {
  before: T;
  after: T;
  location?: { before: EditLocation; after: EditLocation };
};

export interface History<T> {
  present: T;
  past: Edit<T>[];
  future: Edit<T>[];
  group?: symbol;
  location?: EditLocation;
}

export type HistoryAction<T> =
  | { type: "edit"; update: (state: T) => T; group?: symbol; location?: Edit<T>["location"] }
  | { type: "undo" | "redo" };

export function createHistory<T>(present: T): History<T> {
  return { present, past: [], future: [] };
}

export function reduceHistory<T>(history: History<T>, action: HistoryAction<T>, equal = Object.is): History<T> {
  const { present, past, future } = history;
  if (action.type === "undo") {
    const edit = past.at(-1);
    return edit ? { present: edit.before, past: past.slice(0, -1), future: [...future, edit], location: edit.location?.before } : history;
  }
  if (action.type === "redo") {
    const edit = future.at(-1);
    return edit ? { present: edit.after, past: [...past, edit], future: future.slice(0, -1), location: edit.location?.after } : history;
  }
  if (action.type !== "edit") return history;
  const next = action.update(present);
  if (equal(present, next)) return history;

  const previous = action.group && action.group === history.group ? past.at(-1) : undefined;
  const before = previous ? previous.before : present;
  const location = previous?.location && action.location
    ? { before: previous.location.before, after: action.location.after }
    : action.location;
  const entries = previous ? past.slice(0, -1) : past;
  return equal(before, next)
    ? { present: before, past: entries, future: [], location: location?.after }
    : { present: next, past: [...entries.slice(-99), { before, after: next, location }], future: [], group: action.group, location: location?.after };
}
