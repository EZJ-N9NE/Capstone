import { query } from '../db.js';

// Lists categories that have at least one event. `parentId` is null for top-level groups
// (Music, Sports, ...) and points at the group for subcategories (Rock, Basketball, ...).
export async function listCategories(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT c.id, c.name, c.parent_id, COUNT(ec.event_id)::int AS event_count
        FROM categories c
        JOIN event_categories ec ON ec.category_id = c.id
        GROUP BY c.id
        ORDER BY c.name`,
    );
    res.json({
      data: rows.map((r) => ({ id: r.id, name: r.name, parentId: r.parent_id, eventCount: r.event_count })),
      meta: { total: rows.length },
    });
  } catch (err) {
    next(err);
  }
}
