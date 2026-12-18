// Which sections open closed, and how a table cell holds a bulleted list. Pure, tested.

// The syllabus's course training standards open closed: they repeat what the page teaches as the
// figures it is graded to. Matched loosely on the heading, so a section somebody adds under
// another name for the same thing ("CTS", "T-6B CTS items", "Training standards") closes too.
// A heading that only contains the word ("Standard rate turns", "VT-6 Standards") does not.
const STANDARDS = /\bCTS\b|\b(course|training)\s+standards?\b|^\s*standards?\s*$/i;

export const isStandards = (title) => STANDARDS.test(title || '');

// A cell is a plain string. In one of several lines, a line starting "- " is a
// bullet and any other is text; a one-line cell is never a list ("- 3000 feet" is a figure).
// Returns null for a cell with no bullets, else runs in order: { text } or { bullets: [] }.
export function cellRuns(cell) {
  if (typeof cell !== 'string' || !cell.includes('\n') || !/^- /m.test(cell)) return null;
  const runs = [];
  for (const line of cell.split('\n')) {
    const last = runs[runs.length - 1];
    if (/^- /.test(line)) {
      if (last && last.bullets) last.bullets.push(line.slice(2).trim());
      else runs.push({ bullets: [line.slice(2).trim()] });
    } else if (line.trim()) runs.push({ text: line.trim() });
  }
  return runs;
}
