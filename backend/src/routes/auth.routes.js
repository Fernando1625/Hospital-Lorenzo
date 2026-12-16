import { Router } from 'express';

import {
    login,
    refresh,
    logout,
    obtenerPerfil,
    cambiarContrasena
} from '../controllers/auth.controller.js';

import {
    esquemaLogin,
    esquemaRefresh,
    esquemaCambioContrasena
} from '../validators/auth.validator.js';

import { validarBody } from '../middlewares/validation.middleware.js';

import { autenticar } from '../middlewares/auth.middleware.js';

import {
    limitarLogin,
    limitarRefresh,
    limitarCambioContrasena
} from '../middlewares/rate-limit.middleware.js';

const router = Router();

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

router.post('/login', limitarLogin, validarBody(esquemaLogin), login);

router.post('/refresh', limitarRefresh, validarBody(esquemaRefresh), refresh);

router.post('/logout', autenticar, logout);

router.get('/me', autenticar, obtenerPerfil);

router.post(
    '/change-password',
    limitarCambioContrasena,
    autenticar,
    validarBody(esquemaCambioContrasena),
    cambiarContrasena
);

export default router;
