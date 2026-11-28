/** Routes for /api/me: the signed-in user's profile, saved events, recommendations and calendar feed. */

import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateEventSearch } from '../middleware/validate.js';
import { getFavorites, addFavorite, removeFavorite } from '../controllers/favoritesController.js';
import { getRecommendations } from '../controllers/recommendationsController.js';
import { getCalendarFeed, resetCalendarFeed } from '../controllers/calendarController.js';

const router = Router();
// Every route below requires sign-in.
router.use(requireAuth);

router.get('/', (req, res) => {
  res.json({ data: req.user, meta: {} });
});

router.get('/favorites', getFavorites);
router.put('/favorites/:eventId', addFavorite);
router.delete('/favorites/:eventId', removeFavorite);

router.get('/recommendations', validateEventSearch, getRecommendations);

router.get('/calendar', getCalendarFeed);
router.post('/calendar/reset', resetCalendarFeed);

export default router;
