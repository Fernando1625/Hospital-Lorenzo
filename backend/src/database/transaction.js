import { pool } from './pool.js';

export const ejecutarTransaccion = async operacion => {
    if (typeof operacion !== 'function') {
        throw new TypeError('La operacion debe ser una funcion');
    }

    const cliente = await pool.connect();

    let descartarConexion = false;

    try {
        await cliente.query('BEGIN ISOLATION LEVEL READ COMMITTED');

        const resultado = await operacion(cliente);

        const confirmacion = await cliente.query('COMMIT');

        if (confirmacion.command !== 'COMMIT') {
            throw new Error('La transaccion no pudo confirmarse');
        }

        return resultado;
    } catch (error) {
        try {
            await cliente.query('ROLLBACK');
        } catch (errorRollback) {
            descartarConexion = true;

            console.error(
                '[POSTGRESQL] Error al revertir la transaccion:',
                errorRollback.code ?? 'ERROR_ROLLBACK'
            );
        }

        throw error;
    } finally {
        cliente.release(descartarConexion);
    }
};