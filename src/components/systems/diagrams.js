import { lazy } from 'react';

// The diagram each system renders, keyed by its :tab id (systemTabs.js). The Systems page
// and the engine diagram's links to the other systems both read it. Each diagram is its own
// chunk, so opening one system doesn't download the others.
export const DIAGRAMS = {
  hyds: lazy(() => import('./hyds/T6BHydraulicDiagram')),
  engine: lazy(() => import('./engine/T6BEngineDiagram')),
  prop: lazy(() => import('./prop/T6BPropDiagram')),
  oil: lazy(() => import('./oil/T6BOilDiagram')),
  elec: lazy(() => import('./elec/T6BElectricalDiagram')),
  obogs: lazy(() => import('./obogs/T6BObogsDiagram')),
  fuel: lazy(() => import('./fuel/T6BFuelDiagram')),
};

// The T-44C's, keyed by T44C_SYSTEM_TABS.
export const T44C_DIAGRAMS = {
  fuel: lazy(() => import('./t44cFuel/T44CFuelDiagram')),
  elec: lazy(() => import('./t44cElec/T44CElecDiagram')),
  prop: lazy(() => import('./t44cProp/T44CPropDiagram')),
  engine: lazy(() => import('./t44cEngine/T44CEngineDiagram')),
};
