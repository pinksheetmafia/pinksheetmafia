import { Suspense, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { THEME, DIAGRAM_FONT } from './diagramTheme';
import { DIAGRAMS } from './diagrams';
import { SYSTEM_TABS } from './systemTabs';

// Another system's diagram, opened over the engine's from its links to the systems it
// drives. `engine` is the engine's live state: the diagram is drawn as the engine leaves
// it. Its header is one button to the system's own page. Below the diagrams' own modals
// (z-index 100), so a part clicked in here opens over it. Escape closes it only when none
// of those is open.
export default function SystemPopup({ id, engine, onClose }) {
  const panel = useRef(null);
  const navigate = useNavigate();
  const Diagram = DIAGRAMS[id];
  const label = SYSTEM_TABS.find(t => t.id === id)?.label ?? '';

  useEffect(() => {
    const onKey = e => {
      if (e.key !== 'Escape') return;
      if (panel.current?.querySelector('div[style*="position: fixed"]')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!Diagram) return null;
  return createPortal(
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <div ref={panel} onClick={e => e.stopPropagation()} style={{
        background: THEME.bg, border: `1px solid ${THEME.stroke}`, borderRadius: 8,
        width: '100%', maxWidth: 940, maxHeight: '92vh', overflowY: 'auto',
        boxShadow: '0 8px 40px rgba(0,0,0,0.3)', fontFamily: DIAGRAM_FONT,
      }}>
        <div style={{ position: 'sticky', top: 0, zIndex: 1, height: 0 }}>
          <button onClick={onClose} aria-label="Close" style={{
            position: 'absolute', top: 8, right: 12,
            background: 'none', border: 'none', cursor: 'pointer',
            color: THEME.muted, fontSize: 22, lineHeight: 1, padding: 0,
          }}>×</button>
        </div>
        <Suspense fallback={<div style={{ height: 400 }} />}>
          <Diagram engine={engine} fullPage={{
            label,
            onClick: () => { onClose(); navigate(`/primary/systems/${id}`); window.scrollTo(0, 0); },
          }} />
        </Suspense>
      </div>
    </div>,
    document.body,
  );
}
