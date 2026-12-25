import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canon } from '../epsLimits/controlMatch';
import { CASES, EMERGENCIES, cueOf, drawCase, gradeCall, scriptFor, wordingOf } from './t44cCases';

// The SSE Cases tab: one single-engine case at a time as a conversation (t44cCases.js). The card
// shows the script up to the call the student owes and no further, so it never gives away which
// way a question is about to go. The call is typed, or filled by clicking its control on the
// panel, by Reveal or by Skip.
//
// The card is built of the EP card's own rows (`.epl-step`, `.epl-note`, `.epl-decision`), the PF's
// calls numbered. It grows inside a slot of one height and then scrolls, so Reveal under it stays
// put and a student can click straight through a case. `panels` is the page's own cockpit ({ Main, Left, Right }).

const CUES = [{ id: 'named', label: 'Named' }, { id: 'seen', label: 'Indications' }];
const nextSay = (lines, from) => {
  const i = lines.findIndex((l, k) => k >= from && l.kind === 'say');
  return i < 0 ? lines.length : i;
};

// A fresh draw, never the same case and emergency twice running when both are left to chance.
const fresh = (opts, last) => {
  let d = drawCase(opts);
  for (let i = 0; last && !opts.caseId && i < 20 && d.caseId === last.caseId && d.emergency === last.emergency; i += 1) d = drawCase(opts);
  return d;
};

export default function SSECases({ panels, aliases }) {
  const { Main, Left, Right } = panels;
  const [want, setWant] = useState('');           // the emergency asked for, '' for random
  const [cue, setCue] = useState('named');
  const [draw, setDraw] = useState(() => drawCase({ caseId: '1' }));
  const lines = useMemo(() => scriptFor(draw), [draw]);
  const [at, setAt] = useState(() => nextSay(lines, 0));
  const [typed, setTyped] = useState('');
  const [mark, setMark] = useState('');           // the open box's marking
  const [done, setDone] = useState({});           // line id -> { how: 'correct' or 'shown', text }
  const [hint, setHint] = useState(false);
  const [full, setFull] = useState(false);        // the calls are words, so the panel is opt-in
  const inputRef = useRef(null);
  const scriptRef = useRef(null);
  const toBox = useRef(false);                    // put the cursor in the next box

  const open = lines[at] && lines[at].kind === 'say' ? lines[at] : null;

  const begin = useCallback((d) => {
    setDraw(d);
    setAt(nextSay(scriptFor(d), 0));
    setTyped('');
    setMark('');
    setDone({});
    setHint(false);
  }, []);
  const again = (caseId, emergency) => begin(fresh({ caseId, emergency: emergency || undefined }, draw));

  // Everything drawn afresh, an emergency picked from the list included.
  const random = () => {
    setWant('');
    again();
  };

  // The open line is in: show what follows, up to the next call.
  const advance = (how, text = open && open.text) => {
    if (!open) return;
    setDone((m) => ({ ...m, [open.id]: { how, text } }));
    setAt(nextSay(lines, at + 1));
    setTyped('');
    setMark('');
    setHint(false);
  };
  const check = () => {
    if (!open) return;
    const m = gradeCall(typed, open);
    if (m === 'correct') {
      toBox.current = true;
      advance('correct', wordingOf(typed, open));
    } else setMark(m);
  };
  const reveal = () => advance('shown');
  const allAnswers = () => {
    setDone((m) => ({ ...Object.fromEntries(lines.filter((l) => l.kind === 'say').map((l) => [l.id, { how: 'shown', text: l.text }])), ...m }));
    setAt(lines.length);
    setTyped('');
    setMark('');
    setHint(false);
  };

  // The newest line is kept in view inside the script's own box, never by scrolling the page.
  useEffect(() => {
    const box = scriptRef.current;
    if (box) box.scrollTop = box.scrollHeight;
    if (toBox.current && inputRef.current) inputRef.current.focus({ preventScroll: true });
    toBox.current = false;
  }, [at, draw, hint]);

  // A click on the panel: the open call's control fills it, any other marks it red. A call no
  // control answers is left alone.
  const fill = (action, fragment, values, wordings) => {
    if (!open || !open.controls.length) return;
    const said = (wordings || [action]).map((w) => canon(w, aliases));
    if (open.controls.some((c) => said.includes(canon(c, aliases)))) advance('correct');
    else setMark('incorrect');
  };

  const control = open && open.controls[0];
  const api = {
    fill, hint: hint && control ? control : null, shown: [], reveal: null,
    next: control || '', nextAlt: null, engine: null, normalProcedure: false, mixed: false,
  };
  const { place, seen, named } = cueOf(draw);
  const theCase = CASES.find((c) => c.id === draw.caseId);
  const finished = at >= lines.length;
  const numberOf = (line) => lines.filter((l) => l.kind === 'say').indexOf(line) + 1;
  const firstWords = open ? `${open.text.split(' ').slice(0, 2).join(' ')} …` : '';

  return (
    <div className="limits-eps-container epl-page">
      <div className="epl-header">
        <span className="epl-mode-spacer" />
        <div className="epl-title"><h1>T-44C SSE CASES</h1></div>
        <button type="button" className={`epl-mode${full ? '' : ' epl-mode--simple'}`} onClick={() => setFull((f) => !f)}>
          {full ? 'Simple Mode' : 'Full Mode'}
        </button>
      </div>

      <div className="eps-page">
        {full && <div className="epl-band"><Main {...api} /></div>}
        <div className="epl-row">
          {full && (
            <div className="epl-side" style={{ width: 300 }}>
              <Left {...api} />
              <div className="cockpit-side-actions">
                <button type="button" onClick={() => setHint(true)} disabled={!open}>Hint</button>
              </div>
            </div>
          )}

          <div className={`epl-center${full ? '' : ' epl-center--simple'}`}>
            <div className="t44c-case-pick">
              <button type="button" className="t44c-case-random" onClick={random}
                title="A new case, emergency and engine">
                Random
              </button>
              <select aria-label="Case" value={draw.caseId} onChange={(e) => again(e.target.value, want)}>
                {CASES.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <select aria-label="Emergency" value={want}
                onChange={(e) => { setWant(e.target.value); again(draw.caseId, e.target.value); }}>
                <option value="">Random emergency</option>
                {EMERGENCIES.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
              </select>
              <span className="t44c-case-cues" role="group" aria-label="How the emergency is given">
                {CUES.map((c) => (
                  <button key={c.id} type="button" className={cue === c.id ? 'active' : ''} aria-pressed={cue === c.id}
                    onClick={() => setCue(c.id)}>
                    {c.label}
                  </button>
                ))}
              </span>
            </div>

            <div className="t44c-case-slot">
              <div className="epl-card t44c-case-card">
                <div className="epl-card-title">{theCase.title}</div>
                <div className="epl-decision">{place} <strong>{cue === 'named' ? named : seen}</strong></div>
                <div className="t44c-case-script" ref={scriptRef} aria-live="polite">
                  {lines.slice(0, at + (open ? 1 : 0)).map((l) => {
                    if (l.kind === 'do') return <div key={l.id} className="epl-note">{l.text}</div>;
                    const how = (done[l.id] || {}).how;
                    return (
                      <div key={l.id} className={`epl-step${l.kind === 'say' ? '' : ' t44c-case-reply'}`}>
                        <span className="epl-num">{l.kind === 'say' ? `${numberOf(l)}.` : ''}</span>
                        {l === open ? (
                          <input ref={inputRef} type="text" aria-label="Your call" autoComplete="off"
                            className={`epl-input${mark ? ` ${mark}-answer` : ''}`} value={typed}
                            onChange={(e) => { setTyped(e.target.value); setMark(''); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } }} />
                        ) : (
                          <span className={`epl-read${how === 'correct' ? ' correct-answer' : how ? ' epl-read--done' : ''}`}>
                            &ldquo;{(done[l.id] || l).text}&rdquo;{l.kind === 'may' && <em> (recommended, not required)</em>}
                          </span>
                        )}
                        <span className="epl-who">{l.seat}</span>
                      </div>
                    );
                  })}
                  {hint && open && <div className="epl-note">Starts with: &ldquo;{firstWords}&rdquo;</div>}
                  {finished && <div className="epl-done">End of the case.</div>}
                </div>
              </div>
            </div>

            <button type="button" className="t44c-case-reveal" onClick={finished ? random : reveal}>
              {finished ? 'Next random case' : 'Reveal'}
            </button>
            <div className="button-row epl-controls" style={{ justifyContent: 'center', marginTop: 0 }}>
              {!full && <button type="button" onClick={() => setHint(true)} disabled={!open}>Hint</button>}
              <button type="button" onClick={check} disabled={!open}>Check</button>
              <button type="button" onClick={allAnswers} disabled={finished}>All Answers</button>
              <button type="button" onClick={() => begin(draw)}>Reset</button>
            </div>
          </div>

          {full && (
            <div className="epl-side" style={{ width: 300 }}>
              <Right {...api} />
              <div className="cockpit-side-actions">
                <button type="button" onClick={reveal} disabled={!open}>Skip</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
