import { Router } from 'express';
import { verificarEstado } from '../controllers/health.controller.js';

const router = Router();

router.get('/', verificarEstado);

export default router;
