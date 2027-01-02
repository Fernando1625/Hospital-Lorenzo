import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarBody, validarParams, validarQuery } from '../middlewares/validation.middleware.js';

import {
    esquemaCrearAtencion,
    esquemaIdAtencion,
    esquemaIdHistorialPaciente,
    esquemaConsultaHistorial,
    esquemaCrearRectificacion,
    esquemaActualizarAntecedentes
} from '../validators/clinical.validator.js';

import * as controlador from '../controllers/clinical.controller.js';

const router = Router();

const permitirConsulta = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.MEDICO);

const permitirGestionClinica = autorizarRoles(ROLES.MEDICO);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar);

router.get(
    '/pacientes/:pacienteId',
    permitirConsulta,
    validarParams(esquemaIdHistorialPaciente),
    validarQuery(esquemaConsultaHistorial),
    controlador.obtenerHistorial
);

router.get(
    '/pacientes/:pacienteId/antecedentes',
    permitirConsulta,
    validarParams(esquemaIdHistorialPaciente),
    controlador.obtenerAntecedentes
);

router.put(
    '/pacientes/:pacienteId/antecedentes',
    permitirGestionClinica,
    validarParams(esquemaIdHistorialPaciente),
    validarBody(esquemaActualizarAntecedentes),
    controlador.actualizarAntecedentes
);

router.get(
    '/atenciones/:id',
    permitirConsulta,
    validarParams(esquemaIdAtencion),
    controlador.obtenerAtencion
);

router.post(
    '/atenciones',
    permitirGestionClinica,
    validarBody(esquemaCrearAtencion),
    controlador.crearAtencion
);

router.post(
    '/atenciones/:id/rectificaciones',
    permitirGestionClinica,
    validarParams(esquemaIdAtencion),
    validarBody(esquemaCrearRectificacion),
    controlador.crearRectificacion
);

export default router;
