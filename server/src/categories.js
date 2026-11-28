/** HappnHub's category tree: each top-level group and its subcategories. */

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

/** Subcategory name -> parent group name. */
export const PARENT_OF = Object.fromEntries(
  Object.entries(CATEGORY_TREE).flatMap(([parent, children]) => children.map((c) => [c, parent])),
);

/** Every category as { name, parent }, with each group listed before its subcategories. */
export const ALL_CATEGORIES = Object.entries(CATEGORY_TREE).flatMap(([parent, children]) => [
  { name: parent, parent: null },
  ...children.map((name) => ({ name, parent })),
]);

/** Adds each subcategory's parent group and removes duplicates. */
export function withParents(tags) {
  const out = new Set();
  for (const t of tags) {
    if (PARENT_OF[t]) out.add(PARENT_OF[t]);
    out.add(t);
  }
  return [...out];
}
