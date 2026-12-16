import { Router } from 'express';

import { verificarEstado, verificarEstadoOperativo } from '../controllers/health.controller.js';

const router = Router();

router.get('/', verificarEstado);

router.get('/ready', verificarEstadoOperativo);

export default router;
