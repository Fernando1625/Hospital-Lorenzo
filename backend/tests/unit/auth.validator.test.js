import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaLogin,
    esquemaRefresh,
    esquemaCambioContrasena,
    esquemaNuevaContrasena
} from '../../src/validators/auth.validator.js';

const contrasena = 'ContrasenaFicticia2026';

test('Acepta credenciales correctas', () => {
    const resultado = esquemaLogin.safeParse({
        identificador: 'administrador',
        contrasena
    });

    assert.equal(resultado.success, true);
});

test('Normaliza el identificador del usuario', () => {
    const resultado = esquemaLogin.parse({
        identificador: ' ADMINISTRADOR ',
        contrasena
    });

    assert.equal(resultado.identificador, 'administrador');
});

test('Rechaza un identificador vacio', () => {
    const resultado = esquemaLogin.safeParse({
        identificador: '',
        contrasena
    });

    assert.equal(resultado.success, false);
});

test('Rechaza credenciales incompletas', () => {
    const resultado = esquemaLogin.safeParse({
        identificador: 'administrador'
    });

    assert.equal(resultado.success, false);
});

test('Rechaza campos adicionales no autorizados', () => {
    const resultado = esquemaLogin.safeParse({
        identificador: 'administrador',
        contrasena,
        rol: 'Administrador'
    });

    assert.equal(resultado.success, false);
});

test('Rechaza contrasenas que superan el limite de bcrypt', () => {
    const resultado = esquemaLogin.safeParse({
        identificador: 'administrador',
        contrasena: 'a'.repeat(73)
    });

    assert.equal(resultado.success, false);
});

test('Acepta un refresh token con formato correcto', () => {
    const resultado = esquemaRefresh.safeParse({
        refreshToken: 'ab'.repeat(64)
    });

    assert.equal(resultado.success, true);
});

test('Rechaza un refresh token incorrecto', () => {
    const resultado = esquemaRefresh.safeParse({
        refreshToken: 'token-invalido'
    });

    assert.equal(resultado.success, false);
});

test('Acepta un cambio de contrasena valido', () => {
    const resultado = esquemaCambioContrasena.safeParse({
        contrasenaActual: contrasena,
        nuevaContrasena: 'NuevaContrasenaFicticia2026'
    });

    assert.equal(resultado.success, true);
});

test('Rechaza reutilizar la contrasena actual', () => {
    const resultado = esquemaCambioContrasena.safeParse({
        contrasenaActual: contrasena,
        nuevaContrasena: contrasena
    });

    assert.equal(resultado.success, false);
});

test('Rechaza una nueva contrasena insegura', () => {
    assert.equal(esquemaNuevaContrasena.safeParse('123456').success, false);
});
