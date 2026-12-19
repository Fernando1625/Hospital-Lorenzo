import { Router } from 'express';

import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import patientRoutes from './patient.routes.js';
import doctorRoutes from './doctor.routes.js';
import specialtyRoutes from './specialty.routes.js';
import scheduleRoutes from './schedule.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/usuarios', userRoutes);
router.use('/pacientes', patientRoutes);
router.use('/medicos', doctorRoutes);
router.use('/especialidades', specialtyRoutes);
router.use('/horarios', scheduleRoutes);

export default router;
