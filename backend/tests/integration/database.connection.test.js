import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

Object.assign(process.env, {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    DB_NAME: 'hospital_lorenzo',
    DB_USER: 'hospital_backend',
    DB_PASSWORD: 'clave_ficticia_de_pruebas',
    DB_POOL_MAX: '10',
    DB_IDLE_TIMEOUT_MS: '30000',
    DB_CONNECTION_TIMEOUT_MS: '5000',
    APP_TIMEZONE: 'America/Guayaquil',
    CORS_ORIGIN: 'http://localhost:4200',
    JWT_ACCESS_SECRET: 'ab'.repeat(64),
    JWT_ACCESS_TTL_SECONDS: '900',
    AUTH_SESSION_TTL_SECONDS: '28800',
    JWT_ISSUER: 'hospital-lorenzo-backend',
    JWT_AUDIENCE: 'hospital-lorenzo-clientes',
    BCRYPT_ROUNDS: '12'
});

const { pool } = await import('../../src/database/pool.js');

const { verificarConexion } = await import('../../src/database/connection.js');

const { default: app } = await import('../../src/app.js');

const identidadCorrecta = {
    base_datos: 'hospital_lorenzo',
    usuario: 'hospital_backend',
    usuario_sesion: 'hospital_backend',
    zona_horaria: 'America/Guayaquil'
};

const errorEsperado = {
    estadoHttp: 503,
    codigo: 'SERVICIO_NO_DISPONIBLE'
};

let servidor;
let urlBase;

before(async () => {
    servidor = createServer(app);

    await new Promise((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(0, '127.0.0.1', resolve);
    });

    urlBase = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
    try {
        if (servidor?.listening) {
            await new Promise((resolve, reject) => {
                servidor.close(error => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                });
            });
        }
    } finally {
        await pool.end();
    }
});

test('P01 - Verificacion de identidad correcta', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [{ ...identidadCorrecta }]
    }));

    assert.equal(await verificarConexion(), true);
});

test('P02 - Rechaza una base de datos incorrecta', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [
            {
                ...identidadCorrecta,
                base_datos: 'base_ficticia'
            }
        ]
    }));

    await assert.rejects(verificarConexion(), errorEsperado);
});

test('P03 - Rechaza un usuario incorrecto', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [
            {
                ...identidadCorrecta,
                usuario: 'usuario_ficticio'
            }
        ]
    }));

    await assert.rejects(verificarConexion(), errorEsperado);
});

test('P04 - Rechaza una identidad de sesion incorrecta', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [
            {
                ...identidadCorrecta,
                usuario_sesion: 'usuario_ficticio'
            }
        ]
    }));

    await assert.rejects(verificarConexion(), errorEsperado);
});

test('P05 - Rechaza una zona horaria incorrecta', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [
            {
                ...identidadCorrecta,
                zona_horaria: 'UTC'
            }
        ]
    }));

    await assert.rejects(verificarConexion(), errorEsperado);
});

test('P06 - Gestiona una conexion rechazada', async contexto => {
    contexto.mock.method(pool, 'query', async () => {
        throw Object.assign(new Error('Error simulado'), {
            code: 'ECONNREFUSED'
        });
    });

    await assert.rejects(verificarConexion(), errorEsperado);
});

test('P07 - Gestiona errores sin codigo identificador', async contexto => {
    contexto.mock.method(pool, 'query', async () => {
        throw new Error('Tiempo de espera agotado');
    });

    await assert.rejects(verificarConexion(), errorEsperado);
});

test('P08 - Readiness devuelve HTTP 200', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [{ ...identidadCorrecta }]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/health/ready`);

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.exito, true);
    assert.equal(cuerpo.datos.estado, 'disponible');
});

test('P09 - Readiness devuelve HTTP 503', async contexto => {
    contexto.mock.method(pool, 'query', async () => {
        throw Object.assign(new Error('Detalle interno simulado'), {
            code: 'ECONNREFUSED'
        });
    });

    const respuesta = await fetch(`${urlBase}/api/v1/health/ready`);

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 503);

    assert.deepEqual(cuerpo, {
        exito: false,
        mensaje: 'Servicio temporalmente no disponible',
        codigo: 'SERVICIO_NO_DISPONIBLE'
    });
});

test('P10 - Liveness funciona sin PostgreSQL', async contexto => {
    const consulta = contexto.mock.method(pool, 'query', async () => {
        throw new Error('PostgreSQL no disponible');
    });

    const respuesta = await fetch(`${urlBase}/api/v1/health`);

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.exito, true);
    assert.equal(cuerpo.datos.estado, 'operativo');
    assert.equal(consulta.mock.callCount(), 0);
});
