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

let servidor;
let urlBase;

before(async () => {
    servidor = createServer(app);

    await new Promise((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(0, '127.0.0.1', resolve);
    });

    const puerto = servidor.address().port;

    urlBase = `http://127.0.0.1:${puerto}`;
});

after(async () => {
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
});

test('La API responde correctamente', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/health`);
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.exito, true);
    assert.equal(cuerpo.datos.estado, 'operativo');
});

test('La API devuelve una fecha valida', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/health`);
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.ok(!Number.isNaN(Date.parse(cuerpo.datos.fecha)));
});

test('Las rutas inexistentes devuelven un error 404', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/inexistente`);
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 404);
    assert.equal(cuerpo.exito, false);
    assert.equal(cuerpo.codigo, 'RUTA_NO_ENCONTRADA');
});

test('El contenido JSON incorrecto devuelve un error 400', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/health`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: '{"nombre":"Prueba",}'
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 400);
    assert.equal(cuerpo.exito, false);
    assert.equal(cuerpo.codigo, 'JSON_INVALIDO');
});

test('Las solicitudes demasiado grandes devuelven un error 413', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/health`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            contenido: 'a'.repeat(110 * 1024)
        })
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 413);
    assert.equal(cuerpo.exito, false);
    assert.equal(cuerpo.codigo, 'SOLICITUD_DEMASIADO_GRANDE');
});

test('La API no expone el encabezado X-Powered-By', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/health`);

    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.has('x-powered-by'), false);

    await respuesta.json();
});

test('Helmet incorpora encabezados de seguridad', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/health`);

    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get('x-content-type-options'), 'nosniff');

    await respuesta.json();
});

test('CORS permite el origen configurado para Angular', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/health`, {
        headers: {
            Origin: 'http://localhost:4200'
        }
    });

    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get('access-control-allow-origin'), 'http://localhost:4200');

    await respuesta.json();
});
