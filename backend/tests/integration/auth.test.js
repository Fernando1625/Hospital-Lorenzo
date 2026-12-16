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

const { default: app } = await import('../../src/app.js');
const { pool } = await import('../../src/database/pool.js');

const { generarAccessToken } = await import('../../src/utils/token.js');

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

test('Rechaza consultas de perfil sin token', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`);
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'AUTENTICACION_REQUERIDA');
});

test('Rechaza tokens incorrectos', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`, {
        headers: {
            Authorization: 'Bearer token-invalido'
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'TOKEN_INVALIDO');
});

test('Rechaza credenciales incompletas', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            identificador: 'administrador'
        })
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
});

test('Rechaza refresh tokens con formato incorrecto', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            refreshToken: 'token-invalido'
        })
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
});

test('Permite consultar una sesion activa simulada', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [
            {
                id: 1,
                sesion_id: '1',
                nombres: 'Usuario',
                apellidos: 'Prueba',
                nombre_usuario: 'usuario_prueba',
                correo: 'usuario@example.com',
                contrasena_hash: 'hash-ficticio',
                rol: 'Administrador',
                estado: true
            }
        ]
    }));

    const token = generarAccessToken(1, 1, new Date(Date.now() + 3600000));

    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`, {
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.datos.rol, 'Administrador');
    assert.equal(cuerpo.datos.contrasena_hash, undefined);
    assert.equal(cuerpo.datos.token_hash, undefined);
});

test('Rechaza una sesion revocada simulada', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: []
    }));

    const token = generarAccessToken(1, 1, new Date(Date.now() + 3600000));

    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`, {
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'SESION_INVALIDA');
});

test('Las respuestas de autenticacion no se almacenan en cache', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`);

    assert.equal(respuesta.headers.get('cache-control'), 'no-store');

    await respuesta.json();
});

test('Limita los intentos excesivos de inicio de sesion', async () => {
    let respuesta;

    for (let intento = 0; intento < 11; intento++) {
        respuesta = await fetch(`${urlBase}/api/v1/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({})
        });

        await respuesta.json();
    }

    assert.equal(respuesta.status, 429);
});
