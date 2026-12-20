import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import * as controlador from '../controllers/dashboard.controller.js';

const router = Router();

router.use(autenticar);

router.get(
    '/resumen',
    autorizarRoles(ROLES.ADMINISTRADOR, ROLES.MEDICO, ROLES.RECEPCION, ROLES.FACTURACION),
    controlador.obtenerResumen
);

export default router;
