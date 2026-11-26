import { useEffect, useId, useMemo, useRef, useState } from "react";
import { uiText } from "../uiText";
import type { ChordLanguage } from "../music/notation";

interface Option { id: string; name: string; description?: string }

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export default function ProgressionPicker({ options, selectedId, onSelect, language }: {
  options: Option[];
  selectedId: string;
  onSelect: (id: string) => void;
  language: ChordLanguage;
}) {
  const t = uiText(language);
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState(selectedId);
  const selected = options.find(({ id }) => id === selectedId);
  const matches = useMemo(() => options.filter(({ name }) => normalize(name).includes(normalize(query.trim()))), [options, query]);
  const active = matches.find(({ id }) => id === activeId) ?? matches[0];

  function show() {
    setQuery("");
    setActiveId(selectedId);
    setOpen(true);
  }

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  }

  function choose(id: string) {
    onSelect(id);
    close(true);
  }

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (!open || !active) return;
    const container = list.current;
    const row = document.getElementById(`${listId}-${active.id}`);
    if (!container || !row) return;
    const viewport = container.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    if (item.top < viewport.top) container.scrollTop += item.top - viewport.top;
    else if (item.bottom > viewport.bottom) container.scrollTop += item.bottom - viewport.bottom;
  }, [active, listId, open]);

  return (
    <div className="progression-picker" ref={root} onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(false);
    }} onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    }}>
      <button type="button" ref={trigger} className="progression-picker-trigger" aria-haspopup="listbox"
        aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={`${t.progression}: ${selected?.name ?? ""}`}
        onClick={() => open ? close(true) : show()} onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            show();
          }
        }}>
        <span>{selected?.name}{selected?.description && <small>{selected.description}</small>}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="progression-picker-popup">
          <div className="progression-picker-search">
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <circle cx="8" cy="8" r="4.5" /><path d="m11.5 11.5 4 4" />
            </svg>
            <input ref={search} type="text" role="combobox" aria-label={t.search} placeholder={t.search}
              aria-controls={listId} aria-expanded="true" aria-autocomplete="list"
              aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
              value={query} onChange={(event) => { setQuery(event.target.value); setActiveId(""); }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Enter" && active) {
                  event.preventDefault();
                  choose(active.id);
                }
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  const index = matches.indexOf(active);
                  const next = Math.min(matches.length - 1, Math.max(0, index + (event.key === "ArrowDown" ? 1 : -1)));
                  if (matches[next]) setActiveId(matches[next].id);
                }
              }} />
            {query && <button type="button" aria-label={t.clearSearch} title={t.clearSearch} onClick={() => {
              setQuery(""); setActiveId(selectedId); search.current?.focus();
            }}>×</button>}
          </div>
          <ul ref={list} id={listId} role="listbox" tabIndex={-1} aria-label={t.progression}>
            {matches.map((item) => (
              <li role="option" id={`${listId}-${item.id}`} key={item.id} aria-selected={item.id === selectedId}
                data-active={item.id === active?.id || undefined}
                onMouseDown={(event) => event.preventDefault()} onClick={() => choose(item.id)}>
                <span>{item.name}{item.description && <small>{item.description}</small>}</span>
                {item.id === selectedId && <span aria-hidden="true">✓</span>}
              </li>
            ))}
          </ul>
          {matches.length === 0 && <p className="progression-picker-empty" role="status">{t.noResults}</p>}
        </div>
      )}
    </div>
  );
}
