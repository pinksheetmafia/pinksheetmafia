import { avRead } from '../bi/avionics';
import { fmsRead } from '../bi/fms';
import { FMS_FRAME } from '../bi/fmsStarts';
import { createAvionicsStore, deckCtx, deckBugs, deckNow } from './t44cAvionicsStore';
import { fgsRead } from '../bi/fgs';

const title = (store) => {
  const st = store.getSnapshot();
  return fmsRead(st.fms, deckCtx(st)).title.map((r) => r.t).join('').trim();
};
const radar = (store, side) => {
  const st = store.getSnapshot();
  return avRead(st.av[side], st.s, 0, 0, 0, 0, { frame: FMS_FRAME }, null).pfd.radar;
};

describe('the avionics behind the poster\'s live displays', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('begins parked with the FMS cold, on STATUS', () => {
    const store = createAvionicsStore();
    expect(title(store)).toBe('STATUS');
    expect(deckCtx(store.getSnapshot()).onGround).toBe(true);
    expect(radar(store, 'pilot').mode).toBe('STBY');
  });
  it('takes the CDU\'s keys and tells its listeners', () => {
    const store = createAvionicsStore();
    const seen = jest.fn();
    const off = store.subscribe(seen);
    store.key('IDX');
    expect(title(store)).toMatch(/INDEX/);
    expect(seen).toHaveBeenCalled();
    off();
    store.dispose();
  });
  it('runs its clock only while something is subscribed', () => {
    const store = createAvionicsStore();
    jest.advanceTimersByTime(5000);
    expect(store.getSnapshot().t).toBe(0);
    const off = store.subscribe(() => {});
    jest.advanceTimersByTime(3000);
    expect(store.getSnapshot().t).toBe(3);
    off();
    jest.advanceTimersByTime(3000);
    expect(store.getSnapshot().t).toBe(3);
  });
  it('keeps each PFD\'s menu its own and the radar the aircraft\'s: the test shows on both', () => {
    const store = createAvionicsStore();
    store.av('pilot', { type: 'key', id: 'R2' });
    store.av('copilot', { type: 'key', id: 'R2' });
    store.av('pilot', { type: 'menu', menu: 'radar' });
    expect(store.getSnapshot().av.pilot.menu).toBe('radar');
    expect(store.getSnapshot().av.copilot.menu).toBeNull();
    store.av('pilot', { type: 'adv', by: -1 });
    store.av('pilot', { type: 'set' });
    expect(radar(store, 'pilot').test).toBe(true);
    expect(radar(store, 'copilot').test).toBe(true);
    store.av('copilot', { type: 'menu', menu: 'radar' });
    store.av('copilot', { type: 'adv', by: 1 });
    store.av('copilot', { type: 'set' });
    expect(radar(store, 'pilot').mode).toBe('STBY');
  });
  it('TURB alone times out to WX+T on both', () => {
    const store = createAvionicsStore();
    store.av('pilot', { type: 'menu', menu: 'radar' });
    for (let i = 0; i < 5; i += 1) store.av('pilot', { type: 'adv', by: -1 });
    store.av('pilot', { type: 'set' });
    expect(radar(store, 'copilot').mode).toBe('TURB');
    jest.advanceTimersByTime(10000);
    expect(radar(store, 'pilot').mode).toBe('WX+T');
    expect(radar(store, 'copilot').mode).toBe('WX+T');
    store.dispose();
  });
  it('runs a PFD\'s elapsed time from its own key', () => {
    let t = 0;
    const store = createAvionicsStore({ now: () => t });
    store.et('pilot');
    t = 65000;
    const st = store.getSnapshot();
    expect(avRead(st.av.pilot, st.s, 0, store.clock(), 0, 0, { frame: FMS_FRAME }, null).et).toBeCloseTo(65);
    expect(avRead(st.av.copilot, st.s, 0, store.clock(), 0, 0, { frame: FMS_FRAME }, null).et).toBeNull();
  });
  it('works the flight guidance from its panel, the aircraft staying parked', () => {
    const store = createAvionicsStore();
    const at = { ...store.getSnapshot().s };
    store.fgs('HDG');
    expect(store.getSnapshot().fgs.lat).toBe('HDG');
    expect(store.getSnapshot().fgs.fd).toBe(true);
    store.fgs('AP');
    expect(store.getSnapshot().fgs.ap).toBe(true);
    const off = store.subscribe(() => {});
    jest.advanceTimersByTime(5000);
    expect(store.getSnapshot().s).toEqual(at);
    store.fgs('FD');
    off();
  });
  it('turns the panel\'s knobs: courses and heading a degree, speed a knot, altitude 100 feet', () => {
    const store = createAvionicsStore();
    const b = store.getSnapshot();
    store.turn('crs1', 1);
    store.turn('crs2', -1);
    store.turn('hdg', 1);
    store.turn('spd', -1);
    store.turn('alt', 1);
    const n = store.getSnapshot();
    expect(n.crs1).toBe((b.crs1 + 1) % 360);
    expect(n.crs2).toBe((b.crs2 + 359) % 360);
    expect(n.hdg).toBe((b.hdg + 1) % 360);
    expect(n.spd).toBe(b.spd - 1);
    expect(n.alt).toBe(b.alt + 100);
    expect(n.altQuiet).toBe(true);
    store.fgs('SYNC');
    expect(store.getSnapshot().hdg).toBe(b.hdg);
    store.fgs('FD2');
    expect(store.getSnapshot().fd2).toBe(false);
  });
  it('stops flashing a new mode, and the red AP of a disconnect, after their few seconds', () => {
    const store = createAvionicsStore();
    const off = store.subscribe(() => {});
    const read = () => { const st = store.getSnapshot(); return fgsRead(st.fgs, deckNow(st), deckBugs(st)); };
    store.fgs('AP');
    expect(read().lat.flash).toBe(true);
    jest.advanceTimersByTime(15000);
    expect(read().lat.flash).toBe(false);
    store.fgs('AP');
    expect(read().ap).toMatchObject({ color: 'red', flash: true });
    jest.advanceTimersByTime(15000);
    expect(read().ap).toMatchObject({ text: 'YD', color: 'green' });
    off();
  });
  it('resets to the cold FMS', () => {
    const store = createAvionicsStore();
    store.key('IDX');
    store.reset();
    expect(title(store)).toBe('STATUS');
  });
});
