import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarBody, validarParams, validarQuery } from '../middlewares/validation.middleware.js';

import {
    esquemaCrearUsuario,
    esquemaActualizarUsuario,
    esquemaEstadoUsuario,
    esquemaRestablecerContrasena,
    esquemaIdUsuario,
    esquemaConsultaUsuarios
} from '../validators/user.validator.js';

import * as controlador from '../controllers/user.controller.js';

const router = Router();

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar, autorizarRoles(ROLES.ADMINISTRADOR));

router.get('/', validarQuery(esquemaConsultaUsuarios), controlador.listar);

router.get('/roles', controlador.roles);

router.get('/:id', validarParams(esquemaIdUsuario), controlador.obtener);

router.post('/', validarBody(esquemaCrearUsuario), controlador.crear);

router.put(
    '/:id',
    validarParams(esquemaIdUsuario),
    validarBody(esquemaActualizarUsuario),
    controlador.actualizar
);

router.patch(
    '/:id/estado',
    validarParams(esquemaIdUsuario),
    validarBody(esquemaEstadoUsuario),
    controlador.cambiarEstado
);

router.patch(
    '/:id/contrasena',
    validarParams(esquemaIdUsuario),
    validarBody(esquemaRestablecerContrasena),
    controlador.restablecer
);

export default router;
