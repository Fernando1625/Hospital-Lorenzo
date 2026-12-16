import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ROLES } from '../../src/constants/roles.js';

import { autorizarRoles } from '../../src/middlewares/authorization.middleware.js';

const crearSolicitud = rol => ({
    autenticacion: {
        usuario: { rol }
    }
});

test('Permite el acceso al administrador autorizado', () => {
    const middleware = autorizarRoles(ROLES.ADMINISTRADOR);

    let autorizado = false;

    middleware(crearSolicitud(ROLES.ADMINISTRADOR), {}, () => {
        autorizado = true;
    });

    assert.equal(autorizado, true);
});

test('Rechaza el acceso de un medico no autorizado', () => {
    const middleware = autorizarRoles(ROLES.ADMINISTRADOR);

    assert.throws(() => middleware(crearSolicitud(ROLES.MEDICO), {}, () => {}), {
        estadoHttp: 403,
        codigo: 'ACCESO_DENEGADO'
    });
});

test('Rechaza el acceso sin autenticacion', () => {
    const middleware = autorizarRoles(ROLES.ADMINISTRADOR);

    assert.throws(() => middleware({}, {}, () => {}), {
        estadoHttp: 401,
        codigo: 'AUTENTICACION_REQUERIDA'
    });
});

test('Permite configurar varios roles autorizados', () => {
    const middleware = autorizarRoles(ROLES.ADMINISTRADOR, ROLES.RECEPCION);

    let autorizado = false;

    middleware(crearSolicitud(ROLES.RECEPCION), {}, () => {
        autorizado = true;
    });

    assert.equal(autorizado, true);
});

test('Rechaza configuraciones con roles inexistentes', () => {
    assert.throws(() => autorizarRoles('RolInexistente'), TypeError);
});

test('Rechaza configuraciones sin roles', () => {
    assert.throws(() => autorizarRoles(), TypeError);
});
