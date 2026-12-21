import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarParams } from '../middlewares/validation.middleware.js';

import { esquemaIdNotaCredito } from '../validators/credit-note.validator.js';

import * as controlador from '../controllers/credit-note.controller.js';

const router = Router();

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar);

router.use(autorizarRoles(ROLES.ADMINISTRADOR, ROLES.FACTURACION));

router.get('/:id', validarParams(esquemaIdNotaCredito), controlador.obtener);

router.get('/:id/xml', validarParams(esquemaIdNotaCredito), controlador.descargarXml);

router.get('/:id/ride', validarParams(esquemaIdNotaCredito), controlador.descargarRide);

export default router;
