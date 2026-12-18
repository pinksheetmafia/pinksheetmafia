import { avInit, avRead, avReduce } from './avionics';
import { CRP_FRAME } from './approachModel';
import { fixIn } from './navdb';

const fixAt = (id) => fixIn(CRP_FRAME, id);

const run = (st, ...acts) => acts.reduce(avReduce, st);
const at = { x: 0, y: -3, alt: 0 };

describe('the NAV/BRG menu', () => {
  it('cycles the NAV source on L1 only in the menu, never to the FMS', () => {
    let st = run(avInit(), { type: 'key', id: 'L1' });
    expect(st.source).toBe('VOR1');
    st = run(st, { type: 'menu', menu: 'navbrg' }, { type: 'key', id: 'L1' }, { type: 'key', id: 'L1' });
    expect(st.source).toBe('TCN');
    st = run(st, { type: 'key', id: 'L1' });
    expect(st.source).toBe('VOR1');
  });
  it('cycles the #1 pointer on R1 and the #2 on R3', () => {
    const st = run(avInit(), { type: 'menu', menu: 'navbrg' }, { type: 'key', id: 'R1' }, { type: 'key', id: 'R3' }, { type: 'key', id: 'R3' });
    expect(st.brg1).toBe('TCN');
    expect(st.brg2).toBe('TCN');
  });
  it('moves the highlight box with MENU ADV and selects with MENU SET', () => {
    let st = run(avInit(), { type: 'menu', menu: 'navbrg' });
    let r = avRead(st, at, 0, 0);
    expect(r.pfd.lists.source.find((i) => i.cursor).id).toBe('VOR1');
    st = run(st, { type: 'adv', by: -1 });
    r = avRead(st, at, 0, 0);
    expect(r.pfd.lists.source.find((i) => i.cursor).id).toBe('VOR2');
    expect(st.source).toBe('VOR1');
    st = run(st, { type: 'set' });
    expect(st.source).toBe('VOR2');
    st = run(st, { type: 'adv', by: -1 }, { type: 'adv', by: -1 }, { type: 'adv', by: -1 }, { type: 'adv', by: -1 }, { type: 'set' });
    expect(st.brg1).toBe('TCN');
    expect(st.source).toBe('VOR2');
  });
});

describe('the keys and the knob with no menu', () => {
  it('toggles the FORMAT on R1', () => {
    expect(run(avInit(), { type: 'key', id: 'R1' }).format).toBe('arc');
  });
  it('scrolls the PRESET source with MENU ADV and makes it active with MENU SET or L2', () => {
    let st = avInit();
    expect(st.preset).toBe('VOR2');
    st = run(st, { type: 'adv', by: -1 });
    expect(st.preset).toBe('TCN');
    st = run(st, { type: 'set' });
    expect(st.source).toBe('TCN');
    expect(st.preset).toBe('VOR1');
    st = run(st, { type: 'key', id: 'L2' });
    expect(st.source).toBe('VOR1');
  });
  it('starts, stops and blanks ET on L4', () => {
    let st = run(avInit(), { type: 'key', id: 'L4', t: 10 });
    expect(avRead(st, at, 0, 25).et).toBe(15);
    st = run(st, { type: 'key', id: 'L4', t: 30 });
    expect(avRead(st, at, 0, 99).et).toBe(20);
    st = run(st, { type: 'key', id: 'L4', t: 40 });
    expect(avRead(st, at, 0, 99).et).toBeNull();
  });
});

describe('the REFS menu', () => {
  it('holds the defaults until set', () => {
    const { refs } = avInit();
    expect(Object.fromEntries(Object.entries(refs).map(([k, v]) => [k, v.v]))).toEqual({ VT: 102, V2: 102, VR: 91, V1: 91, RA: 500, BARO: 520, VREF: 110 });
    expect(Object.keys(refs).filter((k) => refs[k].on)).toEqual(['VT', 'VR', 'BARO', 'VREF']);
  });
  it('sets the BARO MIN: the key, the knob, the key again', () => {
    let st = run(avInit(), { type: 'menu', menu: 'refs' }, { type: 'key', id: 'R2' });
    expect(st.refs.BARO.on).toBe(false);
    st = run(st, { type: 'key', id: 'R2' });
    expect(st.edit).toBe('BARO');
    st = run(st, { type: 'adv', by: 1 }, { type: 'adv', by: 1 }, { type: 'key', id: 'R2' });
    expect(st.edit).toBeNull();
    expect(st.refs.BARO).toEqual({ v: 540, on: true });
    expect(avRead(st, { ...at, alt: 535 }, 0, 0).min).toBe(true);
    expect(avRead(st, { ...at, alt: 545 }, 0, 0).min).toBe(false);
    st = run(st, { type: 'key', id: 'R2' });
    expect(st.refs.BARO.on).toBe(false);
    expect(avRead(st, { ...at, alt: 535 }, 0, 0).min).toBe(false);
  });
  it('sets a value from the DCP alone: MENU ADV to it, MENU SET, MENU ADV, MENU SET', () => {
    let st = run(avInit(), { type: 'menu', menu: 'refs' }, { type: 'adv', by: -1 }, { type: 'set' });
    expect(st.edit).toBe('VREF');
    st = run(st, { type: 'adv', by: 1 }, { type: 'set' });
    expect(st.refs.VREF).toEqual({ v: 111, on: true });
  });
  it('keeps one of RA and BARO minimums on', () => {
    const st = run(avInit({ baroMin: 213 }), { type: 'menu', menu: 'refs' }, { type: 'key', id: 'R1' });
    expect(st.refs.RA.on).toBe(true);
    expect(st.refs.BARO.on).toBe(false);
    expect(avRead(st, { ...at, alt: 450 }, 0, 0, 0, 13).min).toBe(true);
  });
  it('puts the V speeds that are on on the tape', () => {
    expect(avRead(avInit(), at, 0, 0).pfd.vspeeds).toEqual([{ id: 'VT', v: 102 }, { id: 'VR', v: 91 }]);
    const st = run(avInit(), { type: 'menu', menu: 'refs' }, { type: 'key', id: 'L3' });
    expect(avRead(st, at, 0, 0).pfd.vspeeds).toEqual([{ id: 'VT', v: 102 }]);
  });
  it('uses L4 for V1, not ET, while REFS is up', () => {
    const st = run(avInit(), { type: 'menu', menu: 'refs' }, { type: 'key', id: 'L4', t: 5 });
    expect(st.et.mode).toBe('off');
    expect(st.edit).toBe('V1');
  });
});

describe('the radios on the PFD', () => {
  it('switches the RTU between NAV 1 and NAV 2', () => {
    expect(run(avInit(), { type: 'rtu' }).rtu).toBe(2);
    expect(run(avInit(), { type: 'rtu' }, { type: 'rtu' }).rtu).toBe(1);
  });
  it('calls a NAV radio on a localizer LOC', () => {
    const st = run(avInit(), { type: 'swap', radio: 'nav1' });
    const r = avRead(st, { ...fixAt('GEMJO'), alt: 1600, hdg: 132 }, 132, 0);
    expect(r.nav.source).toBe('LOC1');
    expect(r.pfd.lists.source.find((i) => i.id === 'VOR1').label).toBe('LOC1');
    expect(r.brgs[0]).toBeNull();
  });
  it('shows a radio receiving nothing as invalid', () => {
    const st = run(avInit(), { type: 'tune', radio: 'nav1', field: 'active', value: '113.00' });
    expect(avRead(st, at, 0, 0).nav.invalid).toBe(true);
  });
  it('leaves the distance off a pointer on the active source', () => {
    const r = avRead(avInit({ brg2: 'TCN' }), at, 0, 0);
    expect(r.brgs[0].dist).toBeUndefined();
    expect(r.brgs[1].ident).toBe('NGP');
  });
  test('TFC starts on and R3 toggles it, with no menu up', () => {
    expect(avRead(avInit(), at, 0, 0).pfd.tfc).toBe(true);
    const st = run(avInit(), { type: 'key', id: 'R3' });
    expect(avRead(st, at, 0, 0).pfd.tfc).toBe(false);
    expect(run(st, { type: 'key', id: 'R3' }).tfc).toBe(true);
  });
});
