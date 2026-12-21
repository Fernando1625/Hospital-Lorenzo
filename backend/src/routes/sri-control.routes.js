import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarParams, validarBody } from '../middlewares/validation.middleware.js';

import {
    esquemaIdComprobante,
    esquemaReintentarComprobante
} from '../validators/sri-control.validator.js';

import * as controlador from '../controllers/sri-control.controller.js';

const router = Router();

router.use(autenticar);

router.get(
    '/:id/estado',
    autorizarRoles(ROLES.ADMINISTRADOR, ROLES.FACTURACION),
    validarParams(esquemaIdComprobante),
    controlador.consultarEstado
);

router.post(
    '/:id/reintentar',
    autorizarRoles(ROLES.ADMINISTRADOR),
    validarParams(esquemaIdComprobante),
    validarBody(esquemaReintentarComprobante),
    controlador.reintentar
);

export default router;
