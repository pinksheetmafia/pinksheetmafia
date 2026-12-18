"""Write src/components/bi/navdata.js from the FAA CIFP (FAACIFP18, ARINC 424-18).

    python -I tools/cifp-extract.py "<CIFP folder>/FAACIFP18" src/components/bi/navdata.js

The BI page's approaches (bi/plates.js) and radios (bi/radios.js) read it: the airports, their
runways and localizers, the VHF navaids within reach, the fixes the procedures use, and every
approach procedure of the airports below whose final is flown on a navaid (no RNAV, RNP or GPS;
the user, 2026-12-12). It is generated: rerun it on a new cycle, never edit the output.

Columns are the record's own (1-based in the comments, 0-based in the slices).
"""
import json
import math
import sys

AIRPORTS = ['KCRP', 'KNGP', 'KHRL', 'KMFE', 'KBRO', 'KVCT', 'KCLL']
# Final approach route types flown on a navaid (ARINC 424 5.7): ILS, LOC, LOC back course, VOR
# (with DME), VOR, VOR/DME, TACAN, NDB, NDB/DME, LDA, SDF. Not R (RNAV), H (RNP), P (GPS).
NAVAID_FINALS = set('ILBSVDTNQXU')
REACH = 90  # NM: navaids this near an airport are in the radios' database
# Fixes the hand-typed procedures (bi/plates.js, the plates the CIFP does not code) use, by ident:
# NAS Corpus Christi's (enroute waypoints tagged MIL), Easterwood's ILS 35 and McAllen's VORs.
EXTRA_FIXES = [
    'TYLLR', 'GEMJO', 'STUFN', 'RYNOL', 'HAULS',
    # Typed plates: KCLL ILS 35, KMFE VOR 14 and 32, NAS Corpus Christi.
    'OSUME', 'JERBA', 'COUTH', 'DERRS', 'ROWDY', 'MEKVE', 'WOPSI', 'ZARAL', 'RABOD', 'DIVAN',
    'CISAN', 'JAGTO', 'ROAMM', 'ZAMGU', 'VICCC', 'ZEVOM', 'STOWS', 'BAWWI', 'MACKK', 'JITRO',
    'DIMMR', 'AHLAB', 'DEVVO', 'GLENZ', 'ACVIK', 'YOMEN', 'LALEE', 'ACUXA', 'TOPTY',
]


def dms(s):
    """N27541356 (27 54 13.56) or W097264157 to degrees."""
    if not s.strip():
        return None
    ns = s[0] in 'NS'
    d = int(s[1:3] if ns else s[1:4])
    r = s[3:] if ns else s[4:]
    v = d + int(r[0:2]) / 60 + int(r[2:]) / 360000
    return round(-v if s[0] in 'SW' else v, 7)


def var(s):
    """E0090 to 9.0, W0030 to -3.0."""
    if not s.strip():
        return None
    v = int(s[1:]) / 10
    return -v if s[0] == 'W' else v


def num(s, scale=1):
    s = s.strip()
    if not s:
        return None
    try:
        return int(s) / scale
    except ValueError:
        return None


def nm_between(a, b):
    la = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 60, (a[1] - b[1]) * 60 * math.cos(la))


def channel(freq):
    """A TACAN channel from its paired VHF frequency (MHz)."""
    f = round(freq * 100)
    y = f % 10 == 5
    base = f - (5 if y else 0)
    if 10800 <= base <= 11220:
        n = 17 + (base - 10800) // 10
    elif 11230 <= base <= 11795:
        n = 70 + (base - 11230) // 10
    else:
        return None
    return f"{n}{'Y' if y else 'X'}"


def altitude(s):
    s = s.strip()
    if not s:
        return None
    if s.startswith('FL'):
        return int(s[2:]) * 100
    try:
        return int(s)
    except ValueError:
        return None


def main(src, out):
    lines = open(src, encoding='latin-1').read().splitlines()
    cycle = None
    airports, runways, locs, navaids, fixes, procs = {}, {}, {}, {}, {}, {}
    terminal, enroute, ndbs = {}, {}, {}
    for l in lines:
        if l.startswith('HDR') and 'FAACIFP18' in l and cycle is None:
            cycle = l
        if len(l) < 100 or l[0] != 'S':
            continue
        sec = l[4]
        if sec == 'D' and l[5] == ' ':
            # VHF navaid: ident 14-17, freq 23-27, class 28-32, VOR 33-51, DME ident 52-55,
            # DME 56-74, declination 75-79, DME elevation 80-84, name 94-123.
            ident = l[13:17].strip()
            freq = num(l[22:27], 100)
            cls = l[27:32]
            vor = (dms(l[32:41]), dms(l[41:51]))
            dme = (dms(l[55:64]), dms(l[64:74]))
            at = vor if vor[0] is not None else dme
            # Class 28-32: V a VOR; then D a DME, T a TACAN, M a military TACAN, I an ILS's DME.
            kind = ('VORTAC' if cls[0] == 'V' and cls[1] in 'TM' else 'VOR/DME' if cls[0] == 'V' and cls[1] == 'D'
                    else 'VOR' if cls[0] == 'V' else 'TACAN' if cls[1] in 'TM' else 'DME' if cls[1] in 'DI' else cls.strip())
            navaids.setdefault(ident, []).append({
                'ident': ident, 'name': l[93:123].strip().title(), 'kind': kind,
                'freq': f'{freq:.2f}' if (freq and cls[0] == 'V') else None,
                'chan': channel(freq) if (freq and cls[1] in 'TDMI') else None,
                'lat': at[0], 'lon': at[1], 'dme': None if dme[0] is None or dme == vor else {'lat': dme[0], 'lon': dme[1]},
                'decl': var(l[74:79]), 'elev': num(l[79:84]),
            })
        elif sec == 'D' and l[5] == 'B':
            ndbs[(l[13:17].strip(), l[19:21])] = (dms(l[32:41]), dms(l[41:51]))
        elif sec == 'E' and l[5] == 'A':
            enroute[(l[13:18].strip(), l[19:21])] = (dms(l[32:41]), dms(l[41:51]))
        elif sec == 'P':
            apt = l[6:10]
            sub = l[12]
            if sub == 'A' and apt in AIRPORTS:
                airports[apt] = {'icao': apt, 'name': l[93:123].strip().title(), 'lat': dms(l[32:41]), 'lon': dms(l[41:51]),
                                 'magvar': var(l[51:56]), 'elev': num(l[56:61])}
            elif sub == 'C':
                terminal[(apt, l[13:18].strip())] = (dms(l[32:41]), dms(l[41:51]))
            elif sub == 'N':
                ndbs[(l[13:17].strip(), l[19:21])] = (dms(l[32:41]), dms(l[41:51]))
            elif sub == 'G' and apt in AIRPORTS:
                # Runway: length 23-27, bearing 28-31, threshold 33-51, threshold elevation 67-71,
                # displaced threshold 72-75, TCH 76-77, width 78-80, localizer 82-85.
                rw = l[13:18].strip()[2:]
                runways[f'{apt} {rw}'] = {
                    'lat': dms(l[32:41]), 'lon': dms(l[41:51]), 'length': num(l[22:27]), 'crs': num(l[27:31], 10),
                    'elev': num(l[66:71]), 'displaced': num(l[71:75]), 'tch': num(l[75:77]), 'width': num(l[77:80]),
                    'loc': l[81:85].strip() or None,
                }
            elif sub == 'I' and apt in AIRPORTS:
                # Localizer and glideslope: ident 14-17, category 18, freq 23-27, runway 28-32,
                # localizer 33-51, bearing 52-55 (magnetic, or T for true), glideslope 56-74,
                # position 75-78, GS position 80-83, width 84-87, GS angle 88-90, declination
                # 91-95, TCH 96-97, GS elevation 98-102.
                ident = l[13:17].strip()
                gs = (dms(l[55:64]), dms(l[64:74]))
                locs[f'{apt} {ident}'] = {
                    'airport': apt, 'ident': f'I-{ident[1:]}', 'freq': f'{num(l[22:27], 100):.2f}', 'runway': l[27:32].strip()[2:],
                    'lat': dms(l[32:41]), 'lon': dms(l[41:51]), 'crs': num(l[51:55], 10),
                    'width': num(l[83:87], 100), 'decl': var(l[90:95]),
                    'gs': None if gs[0] is None else {'lat': gs[0], 'lon': gs[1], 'angle': num(l[87:90], 100),
                                                     'tch': num(l[95:97]), 'elev': num(l[97:102])},
                }
            elif sub == 'F' and apt in AIRPORTS and l[13] in NAVAID_FINALS:
                procs.setdefault((apt, l[13:19].strip()), []).append(l)

    # The legs. Route type 20 ('A' a transition, else the final's), transition 21-25, sequence
    # 27-29, fix 30-34 (section 37-38), waypoint description 40-43, turn 44, path terminator
    # 48-49, recommended navaid 51-54 (section 79-80), arc radius 57-62, theta 63-66, rho 67-70,
    # course 71-74, distance or time 75-78, altitude description 83, altitudes 85-89 and 90-94,
    # speed 100-102, vertical angle 103-106, centre fix 107-111 (section 115-116).
    def fix_at(apt, ident, region, s):
        if s == 'PC':
            return terminal.get((apt, ident))
        if s == 'EA':
            return enroute.get((ident, region))
        if s in ('D ', 'DB', 'PN'):
            if s == 'D ':
                n = [x for x in navaids.get(ident, []) if x['lat'] is not None]
                return (n[0]['lat'], n[0]['lon']) if n else None
            return ndbs.get((ident, region))
        if s == 'PG':
            r = runways.get(f'{apt} {ident[2:]}')
            return (r['lat'], r['lon']) if r else None
        return None

    used = {}
    out_procs = {}
    for (apt, pid), recs in sorted(procs.items()):
        if recs[0][38] not in '01':
            continue
        routes = {}
        for l in recs:
            if l[38] not in '01':  # continuation records carry no leg
                continue
            fix = l[29:34].strip()
            if fix:
                at = fix_at(apt, fix, l[34:36], l[36:38])
                if at and at[0] is not None:
                    used[fix] = {'lat': at[0], 'lon': at[1]}
            ctr = l[106:111].strip()
            if ctr:
                at = fix_at(apt, ctr, l[112:114], l[114:116])
                if at and at[0] is not None:
                    used[ctr] = {'lat': at[0], 'lon': at[1]}
            nav = l[50:54].strip()
            dist = l[74:78].strip()
            leg = {
                'pt': l[47:49], 'fix': fix or None, 'desc': l[39:43],
                'turn': l[43].strip() or None, 'navaid': nav or None,
                'arc': num(l[56:62], 1000), 'theta': num(l[62:66], 10), 'rho': num(l[66:70], 10),
                'crs': num(l[70:74], 10),
                'dist': None if not dist else (num(dist[1:], 10) if dist[0] == 'T' else num(dist, 10)),
                'time': bool(dist) and dist[0] == 'T',
                'altDesc': l[82].strip() or None, 'alt1': altitude(l[84:89]), 'alt2': altitude(l[89:94]),
                'speed': num(l[99:102]), 'vangle': num(l[102:106], 100), 'center': ctr or None,
            }
            leg = {k: v for k, v in leg.items() if v not in (None, False, '')}
            route = 'A' if l[19] == 'A' else 'F'
            key = l[20:25].strip() if route == 'A' else 'final'
            routes.setdefault(key, []).append(leg)
        final = routes.pop('final', [])
        mi = next((i for i, g in enumerate(final) if g.get('desc', '    ')[3] == 'M'), None)
        out_procs[f'{apt} {pid}'] = {
            'airport': apt, 'id': pid, 'transitions': routes,
            'final': final if mi is None else final[:mi + 1],
            'missed': [] if mi is None else final[mi + 1:],
        }
    for ident in EXTRA_FIXES:
        hits = [v for (i, _), v in enroute.items() if i == ident]
        if hits:
            used[ident] = {'lat': hits[0][0], 'lon': hits[0][1]}

    # Navaids within reach of an airport: one record an ident (the nearest one).
    out_nav = {}
    for ident, recs in navaids.items():
        best = None
        for r in recs:
            if r['lat'] is None:
                continue
            d = min(nm_between((r['lat'], r['lon']), (a['lat'], a['lon'])) for a in airports.values())
            if d <= REACH and (best is None or d < best[0]):
                best = (d, r)
        if best:
            out_nav[ident] = best[1]

    data = {
        'cycle': cycle.strip() if cycle else None, 'airports': airports, 'runways': runways, 'localizers': locs,
        'navaids': dict(sorted(out_nav.items())), 'fixes': dict(sorted(used.items())), 'procedures': out_procs,
    }
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('// Generated by tools/cifp-extract.py from the FAA CIFP (FAACIFP18). Do not edit: rerun it.\n')
        f.write('// Not for navigation.\n')
        f.write('/* eslint-disable */\n')
        f.write('const NAVDATA = ')
        f.write(json.dumps(data, indent=1, ensure_ascii=False))
        f.write(';\nexport default NAVDATA;\n')
    print(len(airports), 'airports', len(runways), 'runways', len(locs), 'localizers', len(out_nav), 'navaids',
          len(used), 'fixes', len(out_procs), 'procedures')
    print(sorted(out_procs))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
