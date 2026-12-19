import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { limitarDisponibilidad } from '../middlewares/rate-limit.middleware.js';

import { validarBody, validarParams, validarQuery } from '../middlewares/validation.middleware.js';

import {
    esquemaCrearHorario,
    esquemaActualizarHorario,
    esquemaIdHorario,
    esquemaConsultaHorarios,
    esquemaDisponibilidadHorario
} from '../validators/schedule.validator.js';

import * as controlador from '../controllers/schedule.controller.js';

const router = Router();

const permitirGestion = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar, permitirGestion);

router.get('/', validarQuery(esquemaConsultaHorarios), controlador.listar);

router.get(
    '/disponibilidad',
    limitarDisponibilidad,
    validarQuery(esquemaDisponibilidadHorario),
    controlador.disponibilidad
);

router.get('/:id', validarParams(esquemaIdHorario), controlador.obtener);

router.post('/', validarBody(esquemaCrearHorario), controlador.crear);

router.put(
    '/:id',
    validarParams(esquemaIdHorario),
    validarBody(esquemaActualizarHorario),
    controlador.actualizar
);

router.delete('/:id', validarParams(esquemaIdHorario), controlador.eliminar);

export default router;
