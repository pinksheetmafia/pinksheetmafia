import React from 'react';
import { T45C_EPS, T45C_EP_NWC } from './T45C/t45cData';
import { T45C_POSTER, T45C_ALIASES, T45C_BUTTONS, T45C_XREFS, t45cRegion } from './T45C/t45cPoster';
import T45CLimits from './T45C/T45CLimits';
import ActionButtons from './epsLimits/ActionButtons';
import { PosterRegion, usePoster } from './epsLimits/CockpitPoster';
import EPDrill from './epsLimits/EPDrill';
import EPsLimitsShell from './epsLimits/EPsLimitsShell';

// The T-45C's EPs/Limits page: the immediate action items one procedure at a time, and the
// operating limits sheet. Laid out as Primary's cockpit page is (TW4Cockpit.js): the left console
// down the left, the main instrument panel over the EP card in the middle, the right console down
// the right, each cut from the poster with its background transparent, and Primary's own control
// stick under the main panel. The buttons sit in the side columns, as on the T-44C's page: under
// the left console what nothing drawn does (the seat, the pedals, the mask), under the right the
// procedures a step hands off to.
//
// `nwc` gives the page its NWC buttons and Auto NWC toggle, from the NATOPS (t45cData.js).

const TABS = [
  { id: 'eps', label: 'EPs' },
  { id: 'limits', label: 'Limits' },
];

const MAIN = t45cRegion('main-panel');
const LEFT = t45cRegion('left-console');
const RIGHT = t45cRegion('right-console');
const STICK = t45cRegion('stick');

const FRAME = 'epl-band-frame--fluid epl-band-frame--clear';

// Each slot is its own component, so the hook is not called inline in a slot that comes and goes
// with the Simple/Full switch (see T44CEPsLimits.js).
const useT45CPoster = (api) => usePoster({ poster: T45C_POSTER, aliases: T45C_ALIASES, ...api });

function MainPanel(api) {
  const view = useT45CPoster(api);
  return (
    <>
      <PosterRegion region={MAIN} view={view} className={FRAME} />
      <div className="t45c-stick">
        <PosterRegion region={STICK} view={view} className={FRAME} />
      </div>
    </>
  );
}

function LeftSide(api) {
  return (
    <div className="t44c-console">
      <PosterRegion region={LEFT} view={useT45CPoster(api)} className={FRAME} />
      <ActionButtons actions={T45C_BUTTONS} aliases={T45C_ALIASES} {...api} />
    </div>
  );
}

function RightSide(api) {
  return (
    <div className="t44c-console">
      <PosterRegion region={RIGHT} view={useT45CPoster(api)} className={FRAME} />
      <ActionButtons actions={T45C_XREFS} aliases={T45C_ALIASES} {...api} />
    </div>
  );
}

function T45CEPs(game) {
  return (
    <EPDrill
      {...game}
      eps={T45C_EPS}
      nwc={T45C_EP_NWC}
      title="T-45C IMMEDIATE ACTION ITEMS"
      aliases={T45C_ALIASES}
      sideWidth={[200, 270]}
      above={(api) => <MainPanel {...api} />}
      aboveClass="epl-above--panel"
      left={(api) => <LeftSide {...api} />}
      right={(api) => <RightSide {...api} />}
      footnote="* DENOTES IMMEDIATE ACTION ITEMS (NATOPS FIGURE 12.1-4)"
    />
  );
}

function T45CEPsLimits() {
  return (
    <EPsLimitsShell
      school="T-45C"
      basePath="/t45c/eps-limits"
      tabs={TABS}
      epsTab="eps"
      limitsTab="limits"
      renderTab={(tab, game) => (tab === 'limits' ? <T45CLimits {...game} /> : <T45CEPs {...game} />)}
    />
  );
}

export default T45CEPsLimits;
