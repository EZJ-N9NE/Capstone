/** Routes for /api/events. */

import { Router } from 'express';
import { searchEvents, getEventById } from '../controllers/eventsController.js';
import { getEventIcs } from '../controllers/calendarController.js';
import { validateEventSearch } from '../middleware/validate.js';

const router = Router();

// Search: lat, lng, radius, q, category, from, to, limit, offset
router.get('/', validateEventSearch, searchEvents);
router.get('/:id', getEventById);
router.get('/:id/ics', getEventIcs);

export default router;
