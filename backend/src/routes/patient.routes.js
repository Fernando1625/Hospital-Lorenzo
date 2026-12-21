import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarBody, validarParams, validarQuery } from '../middlewares/validation.middleware.js';

import {
    esquemaCrearPaciente,
    esquemaActualizarPaciente,
    esquemaEstadoPaciente,
    esquemaIdPaciente,
    esquemaConsultaPacientes
} from '../validators/patient.validator.js';

import * as controlador from '../controllers/patient.controller.js';

const router = Router();

const permitirConsulta = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION, ROLES.MEDICO);

const permitirGestion = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar);

router.get('/', permitirConsulta, validarQuery(esquemaConsultaPacientes), controlador.listar);

router.get('/:id', permitirConsulta, validarParams(esquemaIdPaciente), controlador.obtener);

router.post('/', permitirGestion, validarBody(esquemaCrearPaciente), controlador.crear);

router.put(
    '/:id',
    permitirGestion,
    validarParams(esquemaIdPaciente),
    validarBody(esquemaActualizarPaciente),
    controlador.actualizar
);

router.patch(
    '/:id/estado',
    permitirGestion,
    validarParams(esquemaIdPaciente),
    validarBody(esquemaEstadoPaciente),
    controlador.cambiarEstado
);

export default router;
