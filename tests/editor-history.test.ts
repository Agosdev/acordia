import { describe, expect, it } from "vitest";
import { createHistory, reduceHistory } from "../src/editor/history";
import { loadProject, projectHistory } from "../src/editor/project";
import { progressionVoicing } from "../src/music/progressions";
import { historyShortcut } from "../src/editor/shortcuts";

describe("editor history", () => {
  const change = (value: number, group?: symbol) => ({
    type: "edit" as const, update: () => value, group,
  });

  it("undoes and redoes successive edits and discards the redo branch on a new edit", () => {
    let history = [1, 2, 3].reduce((history, value) => reduceHistory(history, change(value)), createHistory(0));
    history = reduceHistory(history, { type: "undo" });
    expect(history.present).toBe(2);
    history = reduceHistory(history, { type: "undo" });
    expect(history.present).toBe(1);
    history = reduceHistory(history, { type: "redo" });
    expect(history.present).toBe(2);
    expect(reduceHistory(history, change(2))).toBe(history);
    history = reduceHistory(history, change(7));
    expect(history.future).toHaveLength(0);
    expect(reduceHistory(history, { type: "redo" })).toBe(history);
  });

  it("groups continuous slider values and drops the operation when it returns to its initial value", () => {
    const drag = Symbol();
    const history = [101, 108, 140].reduce((history, value) => reduceHistory(history, change(value, drag)), createHistory(100));
    expect(history.past).toHaveLength(1);
    const undone = reduceHistory(history, { type: "undo" });
    expect(undone.present).toBe(100);
    expect(reduceHistory(undone, { type: "redo" }).present).toBe(140);
    const returned = reduceHistory(history, change(100, drag));
    expect(returned.present).toBe(100);
    expect(returned.past).toHaveLength(0);
  });

  it("keeps at most 100 operations", () => {
    let history = createHistory(0);
    for (let value = 1; value <= 130; value++) history = reduceHistory(history, change(value));
    expect(history.past).toHaveLength(100);
    for (let index = 0; index < 101; index++) history = reduceHistory(history, { type: "undo" });
    expect(history.present).toBe(30);
  });

  it("restores inversion and register together with the correct progression location", () => {
    localStorage.clear();
    const original = loadProject();
    const before = { id: "rock", index: 2 };
    const after = { id: "rock", index: 0 };
    const changed = projectHistory(createHistory(original), {
      type: "edit", location: { before, after },
      update: (project) => ({
        ...project, library: project.library.map((entry) => entry.id === before.id
          ? { ...entry, chords: [{ root: "C", type: "major", raw: "C/E@-1", inversion: 1, octaveShift: -1 }, ...entry.chords] }
          : entry),
      }),
    });
    const undone = projectHistory(changed, { type: "undo" });
    expect(undone.present).toBe(original);
    expect(undone.location).toEqual(before);
    const redone = projectHistory(undone, { type: "redo" });
    expect(redone.location).toEqual(after);
    expect(progressionVoicing(redone.present.library[0].chords[0], "piano").pitches).toEqual([52, 55, 60]);
    expect(redone.present.library[1]).toBe(original.library[1]);
  });
});

describe("global shortcuts", () => {
  it.each([
    ["z", { ctrlKey: true }, "undo"],
    ["z", { metaKey: true }, "undo"],
    ["Z", { ctrlKey: true, shiftKey: true }, "redo"],
    ["Z", { metaKey: true, shiftKey: true }, "redo"],
    ["y", { ctrlKey: true }, "redo"],
    ["y", { metaKey: true }, undefined],
    ["z", { ctrlKey: true, altKey: true }, undefined],
  ] as const)("handles %s with %j", (key, modifiers, expected) => {
    expect(historyShortcut(new KeyboardEvent("keydown", { key, ...modifiers }))).toBe(expected);
  });

  it.each(["input", "textarea"])("leaves native history to a focused %s", (tag) => {
    const input = document.createElement(tag);
    const event = new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true });
    input.addEventListener("keydown", (event) => {
      expect(historyShortcut(event)).toBeUndefined();
      expect(event.defaultPrevented).toBe(false);
    }, { once: true });
    input.dispatchEvent(event);
  });
});
