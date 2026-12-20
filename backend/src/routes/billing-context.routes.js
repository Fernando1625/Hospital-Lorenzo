import { Router } from 'express';

import { ROLES } from '../constants/roles.js';
import { autenticar } from '../middlewares/auth.middleware.js';
import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarQuery, validarParams } from '../middlewares/validation.middleware.js';

import {
    esquemaConsultaPacientesFacturacion,
    esquemaPacienteFacturacion,
    esquemaConsultaAtencionesFacturacion
} from '../validators/billing-context.validator.js';

import * as controlador from '../controllers/billing-context.controller.js';

const router = Router();

const permitirFacturacion = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.FACTURACION);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    return next();
});

router.use(autenticar, permitirFacturacion);

router.get(
    '/pacientes',
    validarQuery(esquemaConsultaPacientesFacturacion),
    controlador.listarPacientes
);

router.get(
    '/pacientes/:pacienteId/atenciones',
    validarParams(esquemaPacienteFacturacion),
    validarQuery(esquemaConsultaAtencionesFacturacion),
    controlador.listarAtenciones
);

export default router;
