import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    contrasenaCompatible,
    contrasenaSegura,
    generarHashContrasena,
    verificarContrasena
} from '../../src/utils/password.js';

const contrasena = 'ContrasenaFicticia2026';

test('Acepta una contrasena segura', () => {
    assert.equal(contrasenaSegura(contrasena), true);
});

test('Rechaza contrasenas demasiado cortas', () => {
    assert.equal(contrasenaSegura('12345678'), false);
});

test('Rechaza contrasenas vacias', () => {
    assert.equal(contrasenaSegura(''), false);
});

test('Rechaza contrasenas superiores a 72 bytes', () => {
    assert.equal(contrasenaCompatible('a'.repeat(73)), false);
});

test('Comprueba el limite de bytes en caracteres Unicode', () => {
    assert.equal(contrasenaCompatible('á'.repeat(36)), true);
    assert.equal(contrasenaCompatible('á'.repeat(37)), false);
});

test('Genera un hash bcrypt correctamente', async () => {
    const hash = await generarHashContrasena(contrasena, 10);

    assert.equal(hash.length, 60);
    assert.notEqual(hash, contrasena);
});

test('Verifica una contrasena correcta', async () => {
    const hash = await generarHashContrasena(contrasena, 10);

    assert.equal(await verificarContrasena(contrasena, hash), true);
});

test('Rechaza una contrasena incorrecta', async () => {
    const hash = await generarHashContrasena(contrasena, 10);

    assert.equal(await verificarContrasena('ContrasenaIncorrecta', hash), false);
});

test('Genera hashes diferentes para la misma contrasena', async () => {
    const primero = await generarHashContrasena(contrasena, 10);
    const segundo = await generarHashContrasena(contrasena, 10);

    assert.notEqual(primero, segundo);
});

test('Rechaza la generacion de hashes con contrasenas inseguras', async () => {
    await assert.rejects(generarHashContrasena('1234', 10), {
        codigo: 'CONTRASENA_INVALIDA'
    });
});

test('Rechaza hashes incorrectos', async () => {
    assert.equal(await verificarContrasena(contrasena, 'hash-invalido'), false);
});

test('Rechaza factores de trabajo incorrectos', async () => {
    await assert.rejects(generarHashContrasena(contrasena, 5), TypeError);
});
