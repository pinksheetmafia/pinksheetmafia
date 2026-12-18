// "QOD" (question of the day) opens every T-45C event's list of discuss items. It is a catch-all
// with nothing to write, so no syllabus lists it (the user, 2026-12-15): the parser drops it, and
// a syllabus published with it hides it when loaded.
export const QOD = /^(?:QOD|question of the day)$/i;
export const isQod = (row) => !!row && QOD.test(String(row.label || '').trim());
