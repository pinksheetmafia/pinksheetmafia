import { gradeAnswer } from '../../utils/answerUtils';

// The five single-engine cases of the T-44C's SSE landing pattern as a conversation, for
// SSECases.js: what the pilot flying says and does, line by line, and what the other seat
// answers. Pure data and rules, no JSX.
//
// A case is drawn (`drawCase`): which emergency, which engine, and how each question the crew
// asks turns out. `scriptFor` writes that draw's lines in order:
//
//   { id, kind: 'say',  seat: 'PF', text, accept, controls }   the student's call, typed
//   { id, kind: 'hear', seat, text }                           what someone else says back
//   { id, kind: 'do',   text }                                 what is done or happening
//   { id, kind: 'may',  seat: 'PF', text }                     a call that is not required
//
// `accept` is every wording that is right, the printed one first. `controls` is the poster
// controls that answer the line, so a click on one fills it; a line with none is typed only.
//
// The student is the pilot flying, in the left seat: a right-side fire extinguisher and both
// bleed air valves are the right seat's, so the PF directs and the right seat asks "concur?".
//
// A flameout loses power at once. A fire, a fuel leak or a propeller malfunction does not: in
// Cases 1 and 2 the aircraft is cleaned up and flown to the downwind first, and the engine is
// shut down wings level at pattern altitude and 120 KIAS (ME FTI §106, pp. 1-38 to 1-39).
// Case 4's three items and the checklist after a wave-off: p. 1-40. Alternate feathering:
// NATOPS §15.14.3. The prop's rpm restored: NATOPS §15.14.1 step 1.

export const CASES = [
  { id: '1', title: 'Case 1. Takeoff to Crosswind', where: 'Just after rotate.' },
  { id: '2', title: 'Case 2. Crosswind Turn', where: 'In the crosswind turn.' },
  { id: '3', title: 'Case 3. Downwind', where: 'On the downwind.' },
  { id: '4', title: 'Case 4. Approach Turn', where: 'In the approach turn, before the 90.' },
  { id: '5', title: 'Case 5. After the 90', where: 'Past the 90, on final.' },
];

export const EMERGENCIES = [
  { id: 'flameout', label: 'Flameout', powerLoss: true },
  { id: 'fire', label: 'Fire' },
  { id: 'leak', label: 'Fuel leak' },
  { id: 'prop', label: 'Prop malfunction' },
];

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const pick = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

// One case drawn. `opts` fixes any part of it ({ caseId, emergency, side, feather, secondary,
// adjusts, past, waveoff }); the rest is random. `secondary` is what a flameout's "Is it a fire
// or fuel leak?" comes back as.
export function drawCase(opts = {}, rand = Math.random) {
  const given = (k, draw) => (opts[k] === undefined || opts[k] === null ? draw() : opts[k]);
  const emergency = given('emergency', () => pick(EMERGENCIES, rand).id);
  const answer = () => { const r = rand(); return r < 0.25 ? 'fire' : r < 0.5 ? 'leak' : 'none'; };
  return {
    caseId: given('caseId', () => pick(CASES, rand).id),
    emergency,
    side: given('side', () => (rand() < 0.5 ? 'left' : 'right')),
    feather: given('feather', () => rand() >= 0.25),
    secondary: emergency === 'flameout' ? given('secondary', answer) : emergency === 'prop' ? 'none' : emergency,
    adjusts: given('adjusts', () => rand() < 0.25),
    past: given('past', () => rand() < 0.5),
    waveoff: given('waveoff', () => rand() < 0.5),
  };
}

// What starts the case, said either way: what is seen, or what the instructor calls it.
export function cueOf(draw) {
  const { side: s, emergency } = draw;
  const { where } = CASES.find((c) => c.id === draw.caseId);
  const place = draw.caseId === '3'
    ? `On the downwind, ${draw.past ? 'past' : 'before'} midfield.` : where;
  const panel = s === 'left' ? 'LH' : 'RH';
  const seen = {
    flameout: `The nose yaws ${s}. ${cap(s)} torque, ITT, N1 and fuel flow are falling.`,
    fire: `The ${panel} FIRE light is on. The ${s} engine is still making power.`,
    leak: `You smell fuel, and the ${s} fuel quantity is dropping fast. The ${s} engine is still making power.`,
    prop: `The ${s} prop is running faster than the other one. The ${s} engine is still making power.`,
  }[emergency];
  const named = {
    flameout: `Simulated ${s} engine flameout.`,
    fire: `Simulated ${s} engine fire.`,
    leak: `Simulated ${s} side fuel leak.`,
    prop: `Simulated ${s} prop malfunction.`,
  }[emergency];
  return { place, seen, named };
}

export function scriptFor(draw) {
  const { caseId, emergency, side: s, feather, secondary, adjusts, past, waveoff } = draw;
  const S = cap(s);
  const right = s === 'right';
  const lines = [];
  const add = (line) => lines.push({ id: `l${lines.length}`, ...line });
  const say = (text, controls = [], ...also) => add({ kind: 'say', seat: 'PF', text, accept: [text, ...also], controls });
  const hear = (text, seat = 'PM') => add({ kind: 'hear', seat, text });
  const act = (text) => add({ kind: 'do', text });
  const may = (text) => add({ kind: 'may', seat: 'PF', text });

  const powerLoss = emergency === 'flameout';
  const early = caseId === '1' || caseId === '2';

  // ---- The pieces every case is made of.
  const powerLever = () => { say(`${S} power lever idle, concur?`, ['Power Lever']); hear('Concur.'); };
  const propLever = () => {
    say(`${S} prop feather, concur?`, ['Prop Lever'], `${S} prop lever feather, concur?`);
    hear('Simulate.');
  };
  const conditionLever = () => {
    say(`${S} condition lever fuel cut off, concur?`, ['Condition Lever']);
    hear('Simulate.');
  };
  const firstThree = () => {
    // A fuel leak starts with the condition lever, then the whole shutdown from the top.
    if (emergency === 'leak') conditionLever();
    say(`This will be an emergency shutdown of the ${s} engine.`, ['Emergency Shutdown Checklist'],
      `This will be an emergency engine shutdown of the ${s} engine.`);
    powerLever();
    propLever();
    conditionLever();
  };
  const didItFeather = () => {
    say('Did the prop feather?', ['Prop Lever']);
    hear(feather ? 'Yes.' : 'No.');
    if (feather) return;
    say('Alternate prop feathering checklist.', ['Alternate Prop Feather Checklist'], 'Alternate prop feather checklist.');
    hear(`${S} condition lever.`);
    say('Fuel cut off.', ['Condition Lever']);
    hear(`${right ? 'Left' : 'Right'} power lever.`);
    say('500 ft-lbs minimum.', ['Power Lever'], '500 foot-pounds minimum.', '500 ft-lbs.', '500 foot-pounds.', '500 minimum.');
    hear('Autofeather switch.');
    say('Holding in test.', ['Autofeather'], 'Hold in test.', 'Test.');
    hear('The prop feathered.');
  };
  const fireOrLeak = () => {
    say('Is it a fire or fuel leak?', [], 'Is it a fire or a fuel leak?');
    hear({ none: 'No.', fire: 'Yes, fire.', leak: 'Yes, fuel leak.' }[secondary]);
    if (secondary === 'none') return;
    say(`${S} firewall valve close, concur?`, ['Firewall Valve']);
    hear('Simulate.');
    if (secondary === 'leak') {
      say('Fire extinguisher not required, concur?', ['Fire Extinguisher'], `${S} fire extinguisher not required, concur?`);
      hear('Concur.');
    } else if (right) {
      say('Discharge the right fire extinguisher.', ['Fire Extinguisher']);
      hear('Right fire extinguisher discharge, concur?', 'RS');
      say('Concur.', ['Fire Extinguisher'], 'Simulate.');
    } else {
      say('Left fire extinguisher discharge, concur?', ['Fire Extinguisher']);
      hear('Simulate.');
    }
    say(`Close the ${s} bleed air valve.`, ['Bleed air valve']);
    hear(`${S} bleed air valve close, concur?`, 'RS');
    say('Concur.', ['Bleed air valve'], 'Simulate.');
  };
  const declare = (what = 'Continue') => {
    const other = what === 'Continue' ? 'Hold' : 'Continue';
    say(`Declare an emergency. ${what} the checklist.`, [], `Declare an emergency. ${other} the checklist.`);
  };
  const cleanUp = () => {
    const long = 'Landing gear up, flaps up.';
    const short = 'Gear up, flaps up.';
    if (caseId === '3') say(short, ['Landing Gear', 'Flaps'], long);
    else say(long, ['Landing Gear', 'Flaps'], short);
  };
  const waveOff = (single) => {
    hear('Wave off.', 'IP');
    const power = ['Power max continuous.', 'Power set.'];
    if (!single) power.reverse();
    say(power[0], ['Power Lever'], power[1]);
    say('Flaps are approach.', ['Flaps'], 'Flaps approach.');
    say('Landing gear up.', ['Landing Gear'], 'Gear up.');
    hear('Landing gear selected up.');
    hear('Landing gear up.');
    say('Flaps up.', ['Flaps']);
    hear('Up.');
    say('Props 1900.', ['Prop Lever']);
  };
  const configure = () => {
    act('Approaching midfield downwind, 800 feet and 120 KIAS.');
    say('Speed checks, set flaps approach.', ['Flaps'], 'Speed checks, flaps approach.');
    hear('Speed checks, flaps approach.');
    say('Speed checks, gear down, landing checklist.', ['Landing Gear'], 'Speed checks, landing gear down, landing checklist.');
    hear('Speed checks, gear down.');
    act('The right seat lowers the gear handle. The Landing Checklist is complete by the 90.');
  };
  const toDownwind = () => {
    act(caseId === '1'
      ? 'Turn crosswind at 300 feet AGL or above with proper interval, and climb to pattern altitude.'
      : 'Continue the turn to downwind, and climb to pattern altitude.');
    act('Wings level on downwind, at pattern altitude and 120 KIAS.');
  };

  // ---- A propeller malfunction: its own questions, no condition lever and no fire question.
  if (emergency === 'prop') {
    say('What is it reading and can I adjust it?', ['Prop Lever'], "What's it reading and can I adjust it?");
    if (adjusts) {
      hear('It was at 2250. It came back to 1900 with the prop lever.');
      act('Normal rpm is restored. No shutdown: continue the pattern.');
      return lines;
    }
    hear('2350, and it does not adjust.');
    act('Overspeed. You are about to lose thrust on this engine: power up on the good engine, and rudder as necessary.');
    const late = caseId === '4' || caseId === '5';
    if (late) {
      act('Do not land with an overspeeding prop.');
      waveOff(false);
      act('Climbing away, under control.');
    } else if (early) {
      cleanUp();
      toDownwind();
    } else if (!past) cleanUp();
    powerLever();
    propLever();
    didItFeather();
    if (feather) say('Alternate prop feathering checklist, not required.', ['Alternate Prop Feather Checklist'], 'Alternate prop feather checklist, not required.');
    say('Land as soon as possible.', ['Land as soon as possible.']);
    say('Declare an emergency.');
    if (early || (caseId === '3' && !past)) configure();
    return lines;
  }

  // ---- Case 5: fly it to the runway.
  if (caseId === '5') {
    act('Power as required to hold at least 110 KIAS, proper rudder. Do not clean up.');
    say("Declare an emergency, we'll handle the EP on the deck.", [], 'Declare an emergency, we will handle the EP on the deck.',
      "Declare an emergency, we'll handle the emergency procedure on the deck.");
    if (!waveoff) {
      act('Props full forward. Land, and handle the emergency on deck.');
      return lines;
    }
    waveOff(powerLoss);
    act('Climbing away at 102 to 110 KIAS. The shutdown is still owed.');
    firstThree();
    didItFeather();
    fireOrLeak();
    say('Continue the checklist.', [], 'Hold the checklist.');
    return lines;
  }

  // ---- Case 4: the first three items, and the rest only after a wave-off.
  if (caseId === '4') {
    act('Power as required, 110 KIAS minimum, proper rudder. Do not clean up.');
    may('Power up, rudder up, not going to clean up.');
    firstThree();
    declare('Hold');
    if (!waveoff) {
      act('Props full forward. Land, and finish the checklist on deck.');
      return lines;
    }
    waveOff(true);
    act('Climbing away at 102 to 110 KIAS. The rest of the shutdown is still owed.');
    didItFeather();
    fireOrLeak();
    say('Continue the checklist.', [], 'Hold the checklist.');
    return lines;
  }

  // ---- Cases 1 to 3.
  if (powerLoss && caseId === '1') {
    say('Power max allowable, landing gear up, airspeed 102.', ['Power Lever', 'Landing Gear', 'Airspeed'],
      'Power max allowable, landing gear up, airspeed 110.', 'Power max allowable, landing gear up, airspeed 102/110.');
  } else if (powerLoss && caseId === '2') {
    act('Roll out of the turn, max power on the operating engine, proper rudder.');
    may('Power up, rudder up, clean up.');
    cleanUp();
    act('Roll back into the turn.');
  } else if (early) {
    act('No power loss: clean up and keep flying the pattern.');
    cleanUp();
    toDownwind();
  } else {
    act('Max power on the operating engine, proper rudder.');
    if (past) act('Holding 800 feet and 120 KIAS: the gear and flaps stay where they are.');
    else {
      may('Power up, rudder up, clean up.');
      cleanUp();
    }
  }
  firstThree();
  act('Pull the props to 1900, reset power, and adjust rudder.');
  didItFeather();
  fireOrLeak();
  declare();
  if (powerLoss && early) act('Continue the climb at 102 to 110 KIAS.');
  if (past && caseId === '3') act('The Landing Checklist is complete by the 90.');
  else configure();
  return lines;
}

// A typed call against its line: 'correct', 'partial', 'incorrect' or ''. Punctuation and
// capitals are ignored, as on the EPs, and so are the ways one word is written.
const sameWords = (t) => String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[?!]/g, ' ')
  .replace(/\bcut[\s-]+off\b/g, 'cutoff')
  .replace(/\bshut[\s-]+down\b/g, 'shutdown')
  .replace(/\bpropeller/g, 'prop')
  .replace(/\bclosed\b/g, 'close')
  .replace(/\bauto[\s-]+feather/g, 'autofeather');

export function gradeCall(typed, line) {
  const marks = line.accept.map((a) => gradeAnswer(sameWords(typed), sameWords(a)));
  return ['correct', '', 'partial'].find((m) => marks.includes(m)) ?? 'incorrect';
}

// The accepted wording a right call matched, so the card prints back what was said (110, not 102).
export const wordingOf = (typed, line) => line.accept
  .find((a) => gradeCall(typed, { accept: [a] }) === 'correct') || line.text;

// Every way a case can go, for the tests and tools/check-posters.js.
export function everyDraw() {
  const both = [true, false];
  const out = [];
  CASES.forEach(({ id: caseId }) => EMERGENCIES.forEach(({ id: emergency }) => ['left', 'right'].forEach((side) => (
    both.forEach((feather) => both.forEach((past) => both.forEach((waveoff) => both.forEach((adjusts) => (
      (emergency === 'flameout' ? ['none', 'fire', 'leak'] : [undefined]).forEach((secondary) => {
        out.push(drawCase({ caseId, emergency, side, feather, past, waveoff, adjusts, secondary }));
      }))))))))));
  return out;
}
