import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateEventSearch } from '../middleware/validate.js';
import { getFavorites, addFavorite, removeFavorite } from '../controllers/favoritesController.js';
import { getRecommendations } from '../controllers/recommendationsController.js';
import { getCalendarFeed, resetCalendarFeed } from '../controllers/calendarController.js';

// Everything under /api/me requires a signed-in user.
const router = Router();
router.use(requireAuth);

// GET /api/me — the signed-in user's profile.
router.get('/', (req, res) => {
  res.json({ data: req.user, meta: {} });
});

router.get('/favorites', getFavorites);
router.put('/favorites/:eventId', addFavorite);
router.delete('/favorites/:eventId', removeFavorite);

// GET /api/me/recommendations?lat=&lng=&radius=&limit=
router.get('/recommendations', validateEventSearch, getRecommendations);

router.get('/calendar', getCalendarFeed);
router.post('/calendar/reset', resetCalendarFeed);

export default router;
