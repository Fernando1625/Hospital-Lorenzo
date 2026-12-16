import { Router } from 'express';

import { verificarEstado, verificarEstadoOperativo } from '../controllers/health.controller.js';

import { limitarDisponibilidad } from '../middlewares/rate-limit.middleware.js';

const router = Router();

router.get('/', verificarEstado);

router.get('/ready', limitarDisponibilidad, verificarEstadoOperativo);

export default router;
