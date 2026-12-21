import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarBody, validarParams, validarQuery } from '../middlewares/validation.middleware.js';

import {
    esquemaCrearFactura,
    esquemaIdFactura,
    esquemaConsultaFacturas,
    esquemaRegistrarPago,
    esquemaAnularFactura
} from '../validators/billing.validator.js';

import * as controlador from '../controllers/billing.controller.js';

import { esquemaEmitirFactura } from '../validators/sri.validator.js';

import * as controladorSri from '../controllers/sri.controller.js';

import { esquemaCrearNotaCredito } from '../validators/credit-note.validator.js';

import * as controladorNotaCredito from '../controllers/credit-note.controller.js';

const router = Router();

const permitirFacturacion = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.FACTURACION);

const permitirAnulacion = autorizarRoles(ROLES.ADMINISTRADOR);

const permitirFacturacionElectronica = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.FACTURACION);

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.use(autenticar);

router.get('/', permitirFacturacion, validarQuery(esquemaConsultaFacturas), controlador.listar);

router.get('/impuestos', permitirFacturacion, controlador.obtenerImpuestos);

router.get('/:id', permitirFacturacion, validarParams(esquemaIdFactura), controlador.obtener);

router.post('/', permitirFacturacion, validarBody(esquemaCrearFactura), controlador.crear);

router.post(
    '/:id/pagos',
    permitirFacturacion,
    validarParams(esquemaIdFactura),
    validarBody(esquemaRegistrarPago),
    controlador.registrarPago
);

router.patch(
    '/:id/anular',
    permitirAnulacion,
    validarParams(esquemaIdFactura),
    validarBody(esquemaAnularFactura),
    controlador.anular
);

router.post(
    '/:id/comprobante/emitir',
    permitirFacturacionElectronica,
    validarParams(esquemaIdFactura),
    validarBody(esquemaEmitirFactura),
    controladorSri.emitir
);

router.get(
    '/:id/comprobante',
    permitirFacturacionElectronica,
    validarParams(esquemaIdFactura),
    controladorSri.obtener
);

router.get(
    '/:id/comprobante/xml',
    permitirFacturacionElectronica,
    validarParams(esquemaIdFactura),
    controladorSri.descargarXml
);

router.get(
    '/:id/comprobante/ride',
    permitirFacturacionElectronica,
    validarParams(esquemaIdFactura),
    controladorSri.descargarRide
);

router.post(
    '/:id/notas-credito',
    permitirFacturacionElectronica,
    validarParams(esquemaIdFactura),
    validarBody(esquemaCrearNotaCredito),
    controladorNotaCredito.emitir
);

router.get(
    '/:id/notas-credito',
    permitirFacturacionElectronica,
    validarParams(esquemaIdFactura),
    controladorNotaCredito.listar
);

export default router;
