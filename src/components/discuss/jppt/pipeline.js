// The communities of a syllabus whose communities fly parts of one chart.
//
// The T-45C MCG (CNATRAINST 1542.167D) is one syllabus for two pipelines: Undergraduate Strike
// flies all of it, and Advanced E-2 stops short, leaving out the blocks the publication says the
// E-2 does not execute. That is the T-44C's P-8, E-6 and C-130 again, one syllabus and the
// community picker, except that the E-2 has no chart of its own: its entry in `postFlows` names
// the blocks it does not fly (`notFlown`) in place of a chart, and the course flow greys them
// when it is chosen. Its Course Data row is matched by `label`, as a community chart's is.
//
// A spec: `{ id, label, dropStages, dropBlocks, keepBlocks }`. `dropStages` names whole stages
// by their chapter title, `dropBlocks` single blocks, and `keepBlocks` blocks of a dropped stage
// the community flies all the same. Pure; the parse is untouched.
export function notFlownBy(doc, { dropStages = [], dropBlocks = [], keepBlocks = [] }) {
  const stagesOut = new Set(doc.stages.filter((s) => dropStages.includes(s.label)).map((s) => s.id));
  return doc.blocks
    .filter((b) => !keepBlocks.includes(b.id) && (stagesOut.has(b.stage) || dropBlocks.includes(b.id)))
    .map((b) => b.id);
}

export function withCommunities(doc, specs) {
  const rows = ((doc.courseLength && doc.courseLength.rows) || []).map((r) => r.label);
  const postFlows = specs.map((spec) => {
    if (!rows.includes(spec.label)) throw new Error(`No Course Data row is called ${spec.label}.`);
    return { id: spec.id, label: spec.label, notFlown: notFlownBy(doc, spec) };
  });
  return { ...doc, postFlows };
}
