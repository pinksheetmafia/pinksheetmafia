import { NAVDATA } from './navdb';
import { pairedFreq, parseNav, parseTacan, tuneNav, tuneTacan, isLocFreq, navChoices, tacanChoices } from './radios';

describe('the radios', () => {
  it('reads frequencies and channels as typed', () => {
    expect(parseNav('115.5').freq).toBe('115.50');
    expect(parseNav('111.30').freq).toBe('111.30');
    expect(parseNav('118.0').error).toBeTruthy();
    expect(parseNav('110.33').error).toBeTruthy();
    expect(parseTacan('87').chan).toBe('87X');
    expect(parseTacan('50y').chan).toBe('50Y');
    expect(parseTacan('127X').error).toBeTruthy();
  });
  it('pairs TACAN channels with VHF as the published stations do', () => {
    expect(pairedFreq('102X')).toBe('115.50'); // CRP
    expect(pairedFreq('87X')).toBe('114.00'); // NGP
    expect(pairedFreq('125X')).toBe('117.80'); // NQI
    expect(pairedFreq('50X')).toBe('111.30'); // I-NGP, Chan 50 on the plate
    expect(pairedFreq('5X')).toBeNull();
  });
  it('tells a localizer by its odd tenth', () => {
    expect(isLocFreq('111.30')).toBe(true);
    expect(isLocFreq('111.20')).toBe(false);
    expect(isLocFreq('115.50')).toBe(false);
  });
  it('receives only the stations it knows, every one that shares the frequency', () => {
    expect(tuneNav('115.50')).toMatchObject({ kind: 'VOR', ids: ['CRP'] });
    expect(tuneNav('111.30').kind).toBe('LOC');
    expect(tuneNav('111.30').keys).toContain('KNGP INGP');
    expect(tuneNav('110.30').keys).toEqual(expect.arrayContaining(['KCRP ICRP', 'KBRO IBRO'])); // shared: the nearest answers
    expect(tuneNav('113.00')).toBeNull();
    expect(tuneTacan('87X').ids).toContain('NGP');
    expect(tuneTacan('102X').ids).toContain('CRP');
    expect(tuneTacan('50X').ids).toContain('INGP'); // I-NGP's DME, Chan 50 on the plate
    expect(tuneTacan('20X')).toBeNull();
  });
  it('offers every pick as something that is received, nearest first', () => {
    const crp = NAVDATA.navaids.CRP;
    const nav = navChoices(crp);
    const tcn = tacanChoices(crp);
    nav.forEach((c) => expect(tuneNav(c.value)).not.toBeNull());
    tcn.forEach((c) => expect(tuneTacan(c.value)).not.toBeNull());
    expect(nav[0].value).toBe('115.50');
    expect(tcn[0].value).toBe('102X');
  });
});
