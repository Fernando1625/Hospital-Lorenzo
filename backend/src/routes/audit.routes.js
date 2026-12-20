import { Router } from 'express';

import { ROLES } from '../constants/roles.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import { autorizarRoles } from '../middlewares/authorization.middleware.js';

import { validarQuery } from '../middlewares/validation.middleware.js';

import { limitarAuditoria } from '../middlewares/rate-limit.middleware.js';

import { esquemaConsultaAuditoria } from '../validators/audit.validator.js';

import * as controlador from '../controllers/audit.controller.js';

const router = Router();

router.use(autenticar, autorizarRoles(ROLES.ADMINISTRADOR));

router.get('/', limitarAuditoria, validarQuery(esquemaConsultaAuditoria), controlador.listar);

export default router;
