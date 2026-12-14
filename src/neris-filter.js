export function filterNerisApparatusTypes(types, query = "") {
  const needle = String(query).trim().toLocaleLowerCase();
  return needle ? types.filter(type => String(type).toLocaleLowerCase().includes(needle)) : [...types];
}
export function reconcileNerisApparatusSelection(preserved, visibleValues, selectedVisibleValues) {
  const next = new Set(preserved);
  for (const value of visibleValues) next.delete(value);
  for (const value of selectedVisibleValues) next.add(value);
  return next;
}
