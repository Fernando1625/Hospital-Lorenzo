import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaCrearUsuario,
    esquemaActualizarUsuario,
    esquemaEstadoUsuario,
    esquemaRestablecerContrasena,
    esquemaIdUsuario,
    esquemaConsultaUsuarios
} from '../../src/validators/user.validator.js';

const usuario = {
    nombres: 'Maria Elena',
    apellidos: 'Usuario Prueba',
    nombreUsuario: 'recepcion_prueba',
    correo: 'recepcion@example.com',
    rol: 'Recepción',
    contrasena: 'RecepcionPrueba2026!'
};

test('Acepta un usuario valido', () => {
    assert.equal(esquemaCrearUsuario.safeParse(usuario).success, true);
});

test('Rechaza un rol inexistente', () => {
    assert.equal(
        esquemaCrearUsuario.safeParse({
            ...usuario,
            rol: 'SuperUsuario'
        }).success,
        false
    );
});

test('Rechaza correos incorrectos', () => {
    assert.equal(
        esquemaCrearUsuario.safeParse({
            ...usuario,
            correo: 'correo-invalido'
        }).success,
        false
    );
});

test('Rechaza campos adicionales no autorizados', () => {
    assert.equal(
        esquemaCrearUsuario.safeParse({
            ...usuario,
            estado: true
        }).success,
        false
    );
});

test('Normaliza el nombre de usuario y el correo', () => {
    const resultado = esquemaCrearUsuario.parse({
        ...usuario,
        nombreUsuario: 'RECEPCION_PRUEBA',
        correo: 'RECEPCION@EXAMPLE.COM'
    });

    assert.equal(resultado.nombreUsuario, 'recepcion_prueba');
    assert.equal(resultado.correo, 'recepcion@example.com');
});

test('Rechaza contrasenas en la actualizacion general', () => {
    assert.equal(esquemaActualizarUsuario.safeParse(usuario).success, false);
});

test('Valida estados booleanos', () => {
    assert.equal(esquemaEstadoUsuario.safeParse({ estado: true }).success, true);

    assert.equal(esquemaEstadoUsuario.safeParse({ estado: 'false' }).success, false);
});

test('Rechaza contrasenas inseguras al restablecer', () => {
    assert.equal(
        esquemaRestablecerContrasena.safeParse({
            nuevaContrasena: '1234'
        }).success,
        false
    );
});

test('Valida identificadores de usuarios', () => {
    assert.equal(esquemaIdUsuario.parse({ id: '2' }).id, 2);

    assert.equal(esquemaIdUsuario.safeParse({ id: '-1' }).success, false);
});

test('Establece los valores iniciales de paginacion', () => {
    assert.deepEqual(esquemaConsultaUsuarios.parse({}), {
        buscar: '',
        pagina: 1,
        limite: 10
    });
});

test('Rechaza limites de paginacion excesivos', () => {
    assert.equal(
        esquemaConsultaUsuarios.safeParse({
            limite: '101'
        }).success,
        false
    );
});

test('Rechaza nombres de usuario con arroba', () => {
    assert.equal(
        esquemaCrearUsuario.safeParse({
            ...usuario,
            nombreUsuario: 'usuario@example.com'
        }).success,
        false
    );
});
