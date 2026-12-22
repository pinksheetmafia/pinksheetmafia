import Systems from './Systems';
import { T44C_SYSTEM_TABS } from './systemTabs';
import { T44C_DIAGRAMS } from './diagrams';

// The T-44C's systems diagrams, at /t44c/systems/:tab.
export default function T44CSystems() {
  return <Systems base="/t44c/systems" tabs={T44C_SYSTEM_TABS} diagrams={T44C_DIAGRAMS} />;
}
