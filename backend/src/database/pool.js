import pg from 'pg';

import { env } from '../config/env.js';

const { Pool } = pg;

if (
    (env.NODE_ENV === 'production' ||
        env.DB_HOST.endsWith('.neon.tech')) &&
    !env.DB_SSL
) {
    throw new Error('Se requiere una conexion SSL segura con PostgreSQL');
}

export const pool = new Pool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,

    ssl: env.DB_SSL
        ? {
              rejectUnauthorized: true
          }
        : false,

    enableChannelBinding: env.DB_SSL,

    max: env.DB_POOL_MAX,
    idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,

    application_name: 'hospital-lorenzo-backend',
    options: `-c timezone=${env.APP_TIMEZONE}`,
    keepAlive: true
});

pool.on('error', error => {
    console.error(
        '[POSTGRESQL] Error en una conexion inactiva:',
        error.code ?? 'ERROR_CONEXION'
    );
});