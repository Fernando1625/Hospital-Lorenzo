import { Router } from 'express';

import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import patientRoutes from './patient.routes.js';
import doctorRoutes from './doctor.routes.js';
import specialtyRoutes from './specialty.routes.js';
import scheduleRoutes from './schedule.routes.js';
import appointmentRoutes from './appointment.routes.js';
import clinicalRoutes from './clinical.routes.js';
import billingRoutes from './billing.routes.js';
import billingContextRoutes from './billing-context.routes.js';
import creditNoteRoutes from './credit-note.routes.js';
import sriControlRoutes from './sri-control.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import auditRoutes from './audit.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/usuarios', userRoutes);
router.use('/pacientes', patientRoutes);
router.use('/medicos', doctorRoutes);
router.use('/especialidades', specialtyRoutes);
router.use('/horarios', scheduleRoutes);
router.use('/citas', appointmentRoutes);
router.use('/historial', clinicalRoutes);
router.use('/facturas/contexto', billingContextRoutes);
router.use('/facturas', billingRoutes);
router.use('/notas-credito', creditNoteRoutes);
router.use('/comprobantes', sriControlRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/auditoria', auditRoutes);

export default router;
