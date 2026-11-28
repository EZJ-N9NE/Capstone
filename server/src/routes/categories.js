/** Routes for /api/categories. */

import { Router } from 'express';
import { listCategories } from '../controllers/categoriesController.js';

const router = Router();

router.get('/', listCategories);

export default router;
