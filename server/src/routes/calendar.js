import { Router } from 'express';
import { getFeedIcs } from '../controllers/calendarController.js';

const router = Router();

// GET /api/calendar/:token.ics — public, the token in the URL is the secret.
router.get('/:token.ics', getFeedIcs);

export default router;
