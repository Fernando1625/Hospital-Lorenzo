import { test } from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from '../../src/errors/app.error.js';
import { transformarErrorPostgreSQL } from '../../src/database/database.error.js';

const casos = [
    ['23505', 409, 'REGISTRO_DUPLICADO'],
    ['23503', 409, 'REFERENCIA_INVALIDA'],
    ['23514', 422, 'RESTRICCION_INCUMPLIDA'],
    ['23502', 422, 'CAMPO_OBLIGATORIO'],
    ['23P01', 409, 'CONFLICTO_EXCLUSION'],
    ['22P02', 400, 'FORMATO_INVALIDO'],
    ['22001', 422, 'LONGITUD_EXCEDIDA'],
    ['22003', 422, 'VALOR_FUERA_DE_RANGO'],
    ['40001', 409, 'CONFLICTO_TRANSACCION'],
    ['40P01', 409, 'CONFLICTO_CONCURRENCIA'],
    ['42501', 500, 'ERROR_INTERNO'],
    ['08006', 503, 'SERVICIO_NO_DISPONIBLE'],
    ['53300', 503, 'SERVICIO_NO_DISPONIBLE'],
    ['57P01', 503, 'SERVICIO_NO_DISPONIBLE'],
    ['ECONNREFUSED', 503, 'SERVICIO_NO_DISPONIBLE'],
    ['ETIMEDOUT', 503, 'SERVICIO_NO_DISPONIBLE']
];

for (const [codigo, estadoHttp, codigoAplicacion] of casos) {
    test(`Transformacion correcta del error ${codigo}`, () => {
        const errorOriginal = Object.assign(new Error('Mensaje interno de prueba'), {
            code: codigo,
            detail: 'Informacion interna ficticia'
        });

        const resultado = transformarErrorPostgreSQL(errorOriginal);

        assert.ok(resultado instanceof AppError);
        assert.equal(resultado.estadoHttp, estadoHttp);
        assert.equal(resultado.codigo, codigoAplicacion);
        assert.notEqual(resultado.message, errorOriginal.message);
        assert.equal(resultado.detail, undefined);
    });
}

test('Conserva los errores personalizados existentes', () => {
    const error = new AppError('Recurso no encontrado', 404, 'RECURSO_NO_ENCONTRADO');

    assert.equal(transformarErrorPostgreSQL(error), error);
});

test('Conserva los errores desconocidos', () => {
    const error = new Error('Error inesperado');

    assert.equal(transformarErrorPostgreSQL(error), error);
});

test('Conserva los errores con codigos no reconocidos', () => {
    const error = Object.assign(new Error('Error desconocido'), {
        code: 'XXXXX'
    });

    assert.equal(transformarErrorPostgreSQL(error), error);
});

test('Gestiona valores nulos e indefinidos sin generar errores', () => {
    assert.equal(transformarErrorPostgreSQL(null), null);
    assert.equal(transformarErrorPostgreSQL(undefined), undefined);
});
