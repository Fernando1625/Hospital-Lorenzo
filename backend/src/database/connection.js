import { pool } from './pool.js';
import { env } from '../config/env.js';
import { AppError } from '../errors/app.error.js';

export const verificarConexion = async () => {
    try {
        const resultado = await pool.query({
            text: `
                SELECT
                    current_database() AS base_datos,
                    current_user AS usuario,
                    session_user AS usuario_sesion,
                    current_setting('TimeZone') AS zona_horaria;
            `,
            query_timeout: env.DB_CONNECTION_TIMEOUT_MS
        });

        const datos = resultado.rows[0];

        if (
            datos.base_datos !== env.DB_NAME
            || datos.usuario !== env.DB_USER
            || datos.usuario_sesion !== env.DB_USER
            || datos.zona_horaria !== env.APP_TIMEZONE
        ) {
            throw new Error('Identidad de conexion incorrecta');
        }

        return true;
    } catch (error) {
        console.error(
            '[POSTGRESQL] Verificacion de conexion fallida:',
            error.code ?? 'ERROR_VERIFICACION_CONEXION'
        );

        throw new AppError(
            'Servicio temporalmente no disponible',
            503,
            'SERVICIO_NO_DISPONIBLE'
        );
    }
};