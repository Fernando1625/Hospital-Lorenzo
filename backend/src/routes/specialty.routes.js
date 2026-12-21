import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarBody, validarParams } from '../middlewares/validation.middleware.js';

import {
    esquemaEspecialidad,
    esquemaEstadoEspecialidad,
    esquemaIdEspecialidad
} from '../validators/specialty.validator.js';

import * as controlador from '../controllers/specialty.controller.js';

const router = Router();

const permitirConsulta = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION);

const permitirGestion = autorizarRoles(ROLES.ADMINISTRADOR);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar);

router.get('/', permitirConsulta, controlador.listar);

router.get('/:id', permitirConsulta, validarParams(esquemaIdEspecialidad), controlador.obtener);

router.post('/', permitirGestion, validarBody(esquemaEspecialidad), controlador.crear);

router.put(
    '/:id',
    permitirGestion,
    validarParams(esquemaIdEspecialidad),
    validarBody(esquemaEspecialidad),
    controlador.actualizar
);

router.patch(
    '/:id/estado',
    permitirGestion,
    validarParams(esquemaIdEspecialidad),
    validarBody(esquemaEstadoEspecialidad),
    controlador.cambiarEstado
);

export default router;
