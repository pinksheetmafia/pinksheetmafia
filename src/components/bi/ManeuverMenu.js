import React, { useEffect, useRef, useState } from 'react';

// The maneuver picker: a button naming the one being flown, opening the sub-nav tab's own list
// (`group`): its `items`, or its `folders` (Approaches: an airport each), every folder closed each
// time it opens (the user). Picking one closes the list; so does Escape or a click outside it.
export const itemsOf = (g) => (g.folders ? g.folders.flatMap(itemsOf) : g.items);
export default function ManeuverMenu({ value, onChange, group }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState({});
  const wrap = useRef(null);
  const current = itemsOf(group).find((i) => i.id === value);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const toggle = () => {
    if (!open) setShown({});
    setOpen(!open);
  };
  const pick = (id) => {
    setOpen(false);
    if (id !== value) onChange(id);
  };

  return (
    <div className="bi-menu" ref={wrap}>
      <button type="button" className="inav-btn bi-menu-trigger" aria-haspopup="true" aria-expanded={open} onClick={toggle}>
        <span>{current ? current.title || current.label : 'Maneuver'}</span>
        <span className="bi-menu-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="bi-menu-panel">
          {group.folders
            ? group.folders.map((f) => <Folder key={f.label} g={f} open={!!shown[f.label]} onToggle={() => setShown((old) => ({ ...old, [f.label]: !old[f.label] }))} value={value} pick={pick} />)
            : <Items items={group.items} value={value} pick={pick} />}
        </div>
      )}
    </div>
  );
}

function Items({ items, value, pick }) {
  return items.map((i) => (
    <button
      key={i.id}
      type="button"
      className={i.id === value ? 'bi-menu-item bi-menu-item--on' : 'bi-menu-item'}
      aria-current={i.id === value ? 'true' : undefined}
      onClick={() => pick(i.id)}
    >
      {i.label}
    </button>
  ));
}

function Folder({ g, open, onToggle, value, pick }) {
  return (
    <div className="bi-menu-group">
      <button type="button" className="bi-menu-folder" aria-expanded={open} onClick={onToggle}>
        <span className="bi-menu-folder-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
        {g.label}
      </button>
      {open && <Items items={g.items} value={value} pick={pick} />}
    </div>
  );
}
