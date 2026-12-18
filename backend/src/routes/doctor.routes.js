import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarBody, validarParams, validarQuery } from '../middlewares/validation.middleware.js';

import {
    esquemaCrearMedico,
    esquemaActualizarMedico,
    esquemaEstadoMedico,
    esquemaIdMedico,
    esquemaConsultaMedicos,
    esquemaVincularUsuario
} from '../validators/doctor.validator.js';

import * as controlador from '../controllers/doctor.controller.js';

const router = Router();

const permitirGestion = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION);

const permitirAdministracion = autorizarRoles(ROLES.ADMINISTRADOR);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar);

router.get('/', permitirGestion, validarQuery(esquemaConsultaMedicos), controlador.listar);

router.get('/:id', permitirGestion, validarParams(esquemaIdMedico), controlador.obtener);

router.post('/', permitirGestion, validarBody(esquemaCrearMedico), controlador.crear);

router.put(
    '/:id',
    permitirGestion,
    validarParams(esquemaIdMedico),
    validarBody(esquemaActualizarMedico),
    controlador.actualizar
);

router.patch(
    '/:id/estado',
    permitirGestion,
    validarParams(esquemaIdMedico),
    validarBody(esquemaEstadoMedico),
    controlador.cambiarEstado
);

router.patch(
    '/:id/usuario',
    permitirAdministracion,
    validarParams(esquemaIdMedico),
    validarBody(esquemaVincularUsuario),
    controlador.vincularUsuario
);

export default router;
