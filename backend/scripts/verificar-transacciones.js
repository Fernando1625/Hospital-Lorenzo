import assert from 'node:assert/strict';

import { pool } from '../src/database/pool.js';
import { ejecutarTransaccion } from '../src/database/transaction.js';

try {
    const resultado = await ejecutarTransaccion(async cliente => {
        const consulta = await cliente.query(`
            SELECT
                current_database() AS base_datos,
                current_user AS usuario,
                current_setting('transaction_isolation') AS aislamiento;
        `);

        return consulta.rows[0];
    });

    assert.equal(resultado.base_datos, 'hospital_lorenzo');
    assert.equal(resultado.usuario, 'hospital_backend');

    console.log('P01 - Transaccion confirmada correctamente');

    assert.equal(resultado.aislamiento, 'read committed');

    console.log('P02 - Nivel de aislamiento correcto');

    const identificadores = await ejecutarTransaccion(async cliente => {
        const primera = await cliente.query(`
            SELECT pg_backend_pid() AS pid;
        `);

        const segunda = await cliente.query(`
            SELECT pg_backend_pid() AS pid;
        `);

        return {
            primera: primera.rows[0].pid,
            segunda: segunda.rows[0].pid
        };
    });

    assert.equal(identificadores.primera, identificadores.segunda);

    console.log('P03 - Misma conexion durante la transaccion');

    await assert.rejects(
        ejecutarTransaccion(async cliente => {
            await cliente.query('SELECT 1');

            throw new Error('ERROR_CONTROLADO');
        }),
        {
            message: 'ERROR_CONTROLADO'
        }
    );

    console.log('P04 - Manejo de error controlado correcto');

    await assert.rejects(
        ejecutarTransaccion(async cliente => {
            await cliente.query('SELECT 1 / 0');
        }),
        {
            code: '22012'
        }
    );

    console.log('P05 - Rollback ante error SQL correcto');

    const conexionPosterior = await pool.query(`
        SELECT 1 AS resultado;
    `);

    assert.equal(conexionPosterior.rows[0].resultado, 1);

    console.log('P06 - Pool operativo despues del rollback');

    await assert.rejects(ejecutarTransaccion(null), TypeError);

    console.log('P07 - Validacion de operaciones incorrectas');

    const conexionesOcupadas = pool.totalCount - pool.idleCount;

    assert.equal(conexionesOcupadas, 0);

    console.log('P08 - Conexiones liberadas correctamente');

    console.log('\n8 de 8 verificaciones completadas correctamente');
} catch (error) {
    console.error(
        'Error durante las pruebas de transacciones:',
        error.code ?? 'ERROR_VERIFICACION'
    );

    process.exitCode = 1;
} finally {
    await pool.end();
}
