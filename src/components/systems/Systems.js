import React, { Suspense, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { SYSTEM_TABS } from './systemTabs';
import { DIAGRAMS } from './diagrams';

// One page for every aircraft's systems: the T-6B's by default, another aircraft's by passing
// its own address, tab list and diagrams (systemTabs.js, diagrams.js).
function Systems({ base = '/primary/systems', tabs = SYSTEM_TABS, diagrams = DIAGRAMS }) {
  const { tab } = useParams();
  const navigate = useNavigate();
  const TABS = useMemo(() => tabs.map(t => ({ ...t, Diagram: diagrams[t.id] })), [tabs, diagrams]);
  // Fall back to the first listed system for a missing *or* unrecognized :tab, so a bad URL
  // never renders a nav bar over an empty page.
  const active = TABS.find(t => t.id === tab) || TABS.find(t => !t.unlisted);
  const { Diagram } = active;

  return (
    <div>
      {/* An aircraft with one system has nothing to switch between, so no bar. */}
      {TABS.length > 1 && (
        <div className="sub-navbar sub-navbar--scrollable" style={{ marginBottom: 0 }}>
          {TABS.filter(t => !t.unlisted || t.id === active.id).map(({ id, label }) => (
            <span
              key={id}
              className={active.id === id ? 'active' : ''}
              onClick={() => navigate(`${base}/${id}`)}
              style={{ cursor: 'pointer' }}
            >
              {label}
            </span>
          ))}
        </div>
      )}
      {/* .systems-floor is the page colour a screen tall, so the footer doesn't jump while a
          diagram's chunk loads. */}
      <div className="systems-floor">
        <Suspense fallback={null}>
          <Diagram />
        </Suspense>
      </div>
    </div>
  );
}

export default Systems;
