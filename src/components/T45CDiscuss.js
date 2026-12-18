import React from 'react';
import Discuss from './discuss/Discuss';
import { T45C_SYLLABUS_ID } from './discuss/SyllabusContext';

// The T-45C's Discussion Items tab. The T-45C is a school of its own (`school: 'T-45C'`), so its
// pages will be written for its own NATOPS, FTIs and the TW-1/TW-2 SOPs. Its MCG (CNATRAINST
// 1542.167D) is one syllabus for two pipelines, as the T-44C's is for P-8, E-6 and C-130: the
// community picker offers Strike and Advanced E-2, and the E-2, which stops short of the
// tactical stages, greys the blocks it does not fly (jppt/pipeline.js).

function T45CDiscuss() {
  return (
    <Discuss
      base="/t45c/discuss"
      school="T-45C"
      syllabusId={T45C_SYLLABUS_ID}
      syllabusName="T-45C Strike"
    />
  );
}

export default T45CDiscuss;
