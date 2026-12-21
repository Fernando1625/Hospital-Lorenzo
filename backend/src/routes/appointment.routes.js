import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { limitarDisponibilidad } from '../middlewares/rate-limit.middleware.js';

import { validarBody, validarParams, validarQuery } from '../middlewares/validation.middleware.js';

import {
    esquemaCrearCita,
    esquemaReprogramarCita,
    esquemaIdCita,
    esquemaEstadoCita,
    esquemaConsultaCitas,
    esquemaDisponibilidadCita
} from '../validators/appointment.validator.js';

import * as controlador from '../controllers/appointment.controller.js';

const router = Router();

const permitirConsulta = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION, ROLES.MEDICO);

const permitirGestion = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar, permitirConsulta);

router.get('/', validarQuery(esquemaConsultaCitas), controlador.listar);

router.get(
    '/disponibilidad',
    permitirGestion,
    limitarDisponibilidad,
    validarQuery(esquemaDisponibilidadCita),
    controlador.disponibilidad
);

router.get('/:id', validarParams(esquemaIdCita), controlador.obtener);

router.post('/', permitirGestion, validarBody(esquemaCrearCita), controlador.crear);

router.put(
    '/:id',
    permitirGestion,
    validarParams(esquemaIdCita),
    validarBody(esquemaReprogramarCita),
    controlador.reprogramar
);

router.patch(
    '/:id/estado',
    validarParams(esquemaIdCita),
    validarBody(esquemaEstadoCita),
    controlador.cambiarEstado
);

export default router;
