/**
 * Command Palette — press ⌘K / Ctrl+K anywhere to summon a fuzzy-searchable
 * list of every action, run it with the keyboard, never touch a menu.
 *
 * This is the "zero-friction actions" pattern the best modern tools (Rows,
 * Linear, VS Code) win on: the fastest path from intent to action. It's also
 * the natural future home for natural-language / AI commands ("sum column B").
 *
 * Self-contained: always mounted, listens for the global shortcut, and only
 * renders the overlay while open. Wired to the real store actions.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAccelStore } from '../store/accel-store';
import './CommandPalette.css';

interface Command {
  id: string;
  title: string;
  hint?: string;
  keywords?: string;
  run: () => void;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const store = useAccelStore();
  const { selectedCell, sheetNames, activeSheet } = store;

  // Global ⌘K / Ctrl+K to open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Reset transient state whenever the palette opens.
  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      // Focus after the element mounts.
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const cell = selectedCell;
    const list: Command[] = [
      { id: 'undo', title: 'Undo', hint: '⌘Z', run: () => store.undo() },
      { id: 'redo', title: 'Redo', hint: '⌘⇧Z', run: () => store.redo() },
      { id: 'sheet-new', title: 'New sheet', keywords: 'add tab', run: () => store.addSheet() },
      {
        id: 'graph-new',
        title: 'New graph sheet',
        keywords: 'plot chart desmos',
        run: () => store.addGraphSheet(true),
      },
    ];

    if (cell) {
      const { row, col } = cell;
      const bold = store.getCellObject(row, col)?.format?.bold ?? false;
      list.push(
        { id: 'bold', title: bold ? 'Remove bold' : 'Bold cell', hint: '⌘B', run: () => store.formatCell(row, col, { bold: !bold }) },
        { id: 'row-above', title: 'Insert row above', keywords: 'add', run: () => store.insertRow(row) },
        { id: 'row-below', title: 'Insert row below', keywords: 'add', run: () => store.insertRow(row + 1) },
        { id: 'row-del', title: 'Delete row', run: () => store.deleteRow(row) },
        { id: 'col-left', title: 'Insert column left', keywords: 'add', run: () => store.insertColumn(col) },
        { id: 'col-right', title: 'Insert column right', keywords: 'add', run: () => store.insertColumn(col + 1) },
        { id: 'col-del', title: 'Delete column', run: () => store.deleteColumn(col) },
        { id: 'freeze', title: 'Freeze panes at selection', keywords: 'lock header', run: () => store.setFreeze(row, col) },
      );
    }
    list.push({ id: 'unfreeze', title: 'Unfreeze panes', keywords: 'lock header', run: () => store.setFreeze(0, 0) });

    // Jump to any sheet.
    for (const name of sheetNames) {
      if (name === activeSheet) continue;
      list.push({ id: `go-${name}`, title: `Go to sheet: ${name}`, keywords: 'switch jump tab', run: () => store.setActiveSheet(name) });
    }
    return list;
  }, [store, selectedCell, sheetNames, activeSheet]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => (c.title + ' ' + (c.keywords ?? '')).toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (active >= filtered.length) setActive(0);
  }, [filtered.length, active]);

  if (!open) return null;

  const runAt = (i: number) => {
    const cmd = filtered[i];
    if (!cmd) return;
    setOpen(false);
    cmd.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runAt(active);
    }
  };

  return (
    <div className="cmdk-backdrop" onMouseDown={() => setOpen(false)}>
      <div className="cmdk-panel" role="dialog" aria-label="Command palette" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="cmdk-input"
          placeholder="Type a command…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Command search"
        />
        <ul className="cmdk-list" role="listbox">
          {filtered.length === 0 && <li className="cmdk-empty">No matching commands</li>}
          {filtered.map((c, i) => (
            <li
              key={c.id}
              role="option"
              aria-selected={i === active}
              className={`cmdk-item${i === active ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                runAt(i);
              }}
            >
              <span className="cmdk-title">{c.title}</span>
              {c.hint && <span className="cmdk-hint">{c.hint}</span>}
            </li>
          ))}
        </ul>
        <div className="cmdk-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> run</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
