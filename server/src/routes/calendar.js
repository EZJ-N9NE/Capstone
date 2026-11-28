/** Routes for /api/calendar. Public: the token in the URL is the key. */

import { Router } from 'express';
import { getFeedIcs } from '../controllers/calendarController.js';

const router = Router();

router.get('/:token.ics', getFeedIcs);

export default router;
