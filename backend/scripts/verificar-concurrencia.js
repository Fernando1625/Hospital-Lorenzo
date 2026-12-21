import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';

import { env } from '../src/config/env.js';
import { pool } from '../src/database/pool.js';
import { verificarConexion } from '../src/database/connection.js';

const iniciar = async cliente => {
    await cliente.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    await cliente.query("SET LOCAL lock_timeout = '2s'");
    await cliente.query("SET LOCAL statement_timeout = '5s'");
};

const clave = [randomInt(1, 2147483647), randomInt(1, 2147483647)];

const obtenerBloqueo = async cliente => {
    const resultado = await cliente.query(
        'SELECT pg_try_advisory_xact_lock($1::integer, $2::integer) AS adquirido',
        clave
    );

    return resultado.rows[0].adquirido;
};

const liberar = async cliente => {
    if (!cliente) return;

    try {
        await cliente.query('ROLLBACK');
        cliente.release();
    } catch (error) {
        cliente.release(error);
    }
};

let clienteA;
let clienteB;

try {
    assert.notEqual(env.NODE_ENV, 'production', 'No ejecutar en produccion');

    assert.ok(env.DB_POOL_MAX >= 2, 'Se requieren dos conexiones');

    const citaId = Number(process.argv[2]);

    assert.ok(
        Number.isInteger(citaId) && citaId > 0 && citaId <= 2147483647,
        'Indica el ID de una cita de prueba existente'
    );

    await verificarConexion();

    clienteA = await pool.connect();
    clienteB = await pool.connect();

    await iniciar(clienteA);
    await iniciar(clienteB);

    const sesion = async cliente => {
        const resultado = await cliente.query(`
            SELECT
                pg_backend_pid() AS pid,
                current_setting('transaction_isolation') AS aislamiento
        `);

        return resultado.rows[0];
    };

    const sesionA = await sesion(clienteA);
    const sesionB = await sesion(clienteB);

    assert.notEqual(sesionA.pid, sesionB.pid);

    console.log('P01 - Dos conexiones independientes');

    assert.equal(sesionA.aislamiento, 'read committed');
    assert.equal(sesionB.aislamiento, 'read committed');

    console.log('P02 - Aislamiento correcto');

    assert.equal(await obtenerBloqueo(clienteA), true);
    assert.equal(await obtenerBloqueo(clienteB), false);

    console.log('P03 - Bloqueo exclusivo entre transacciones');

    await clienteA.query('ROLLBACK');

    assert.equal(await obtenerBloqueo(clienteB), true);

    console.log('P04 - Bloqueo liberado al revertir');

    await clienteB.query('COMMIT');

    await iniciar(clienteA);
    await iniciar(clienteB);

    assert.equal(await obtenerBloqueo(clienteA), true);

    console.log('P05 - Bloqueo liberado al confirmar');

    const cita = await clienteA.query(
        'SELECT id FROM public.citas WHERE id = $1 FOR UPDATE NOWAIT',
        [citaId]
    );

    assert.equal(cita.rowCount, 1, 'La cita de prueba no existe');

    await assert.rejects(
        clienteB.query('SELECT id FROM public.citas WHERE id = $1 FOR UPDATE NOWAIT', [citaId]),
        { code: '55P03' }
    );

    console.log('P06 - Bloqueo real de una cita entre conexiones');

    await clienteA.query('ROLLBACK');
    await clienteB.query('ROLLBACK');

    await iniciar(clienteB);

    const citaLiberada = await clienteB.query(
        'SELECT id FROM public.citas WHERE id = $1 FOR UPDATE NOWAIT',
        [citaId]
    );

    assert.equal(citaLiberada.rowCount, 1);

    await clienteB.query('ROLLBACK');

    console.log('P07 - Cita disponible despues del rollback');

    const restricciones = [
        ['horarios', 'ex_horarios_superposicion', 'x'],
        ['citas', 'ex_citas_medico', 'x'],
        ['citas', 'ex_citas_paciente', 'x'],
        ['facturas', 'facturas_atencion_id_key', 'u'],
        ['pagos', 'pagos_factura_id_key', 'u'],
        ['comprobantes_electronicos', 'comprobantes_electronicos_clave_acceso_key', 'u'],
        ['comprobantes_electronicos', 'uq_comprobantes_secuencial', 'u'],
        ['tareas_pendientes', 'tareas_pendientes_clave_idempotencia_key', 'u']
    ];

    for (const [tabla, nombre, tipo] of restricciones) {
        const resultado = await clienteA.query(
            `SELECT conname FROM pg_catalog.pg_constraint
            WHERE conrelid = $1::regclass
                AND conname = $2
                AND contype::text = $3
                AND convalidated`,
            [`public.${tabla}`, nombre, tipo]
        );

        assert.equal(resultado.rowCount, 1, `Restriccion faltante: ${nombre}`);
    }

    console.log('P08 - Restricciones de integridad presentes');

    console.log('\n8 de 8 verificaciones completadas correctamente');
} catch (error) {
    console.error('Error en las pruebas:', error.code ?? error.message);

    process.exitCode = 1;
} finally {
    await Promise.all([liberar(clienteA), liberar(clienteB)]);

    await pool.end();
}
