// HappnHub's own category tree. Each event is tagged with every category that fits it,
// and every subcategory tag also brings in its parent (a "Rock" event is always "Music" too).
// The ingest script syncs this tree into the categories table and removes anything not listed.
export const CATEGORY_TREE = {
  Music: [
    'Rock', 'Pop', 'Hip-Hop & R&B', 'Electronic & Dance', 'Country & Folk',
    'Jazz & Blues', 'Latin', 'Classical & Opera', 'Festivals',
  ],
  'Arts & Theater': ['Broadway & Musicals', 'Dance', 'Shows & Entertainment', 'Film'],
  Comedy: [],
  Family: [],
  Sports: [
    'Basketball', 'Baseball', 'Football', 'Hockey', 'Soccer', 'Volleyball', 'Tennis',
    'Golf', 'Combat Sports', 'Motorsports', 'Rodeo & Horse Racing',
  ],
};

export const PARENT_OF = Object.fromEntries(
  Object.entries(CATEGORY_TREE).flatMap(([parent, children]) => children.map((c) => [c, parent])),
);

export const ALL_CATEGORIES = Object.entries(CATEGORY_TREE).flatMap(([parent, children]) => [
  { name: parent, parent: null },
  ...children.map((name) => ({ name, parent })),
]);

// Adds each tag's parent category and removes duplicates.
export function withParents(tags) {
  const out = new Set();
  for (const t of tags) {
    if (PARENT_OF[t]) out.add(PARENT_OF[t]);
    out.add(t);
  }
  return [...out];
}
