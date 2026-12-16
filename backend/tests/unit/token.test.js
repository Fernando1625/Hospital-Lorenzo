import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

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

const { generarAccessToken, verificarAccessToken, generarRefreshToken, generarHashToken } =
    await import('../../src/utils/token.js');

const expiracion = () => {
    return new Date(Date.now() + 3600000);
};

test('Genera y verifica un access token valido', () => {
    const token = generarAccessToken(1, 1, expiracion());

    const datos = verificarAccessToken(token);

    assert.equal(datos.sub, '1');
    assert.equal(datos.sid, '1');
    assert.equal(datos.tipo, 'access');
});

test('El access token respeta su tiempo maximo', () => {
    const token = generarAccessToken(1, 1, expiracion());

    const datos = verificarAccessToken(token);

    assert.ok(datos.exp - datos.iat <= 900);
});

test('El access token no supera la expiracion de la sesion', () => {
    const fecha = new Date(Date.now() + 120000);

    const token = generarAccessToken(1, 1, fecha);

    const datos = verificarAccessToken(token);

    assert.ok(datos.exp <= Math.floor(fecha.getTime() / 1000));
});

test('Rechaza tokens invalidos', () => {
    assert.throws(() => verificarAccessToken('token-invalido'), {
        codigo: 'TOKEN_INVALIDO'
    });
});

test('Rechaza tokens con una firma diferente', () => {
    const token = jwt.sign(
        {
            sid: '1',
            tipo: 'access'
        },
        Buffer.from('cd'.repeat(64), 'hex'),
        {
            algorithm: 'HS256',
            subject: '1',
            issuer: 'hospital-lorenzo-backend',
            audience: 'hospital-lorenzo-clientes',
            expiresIn: 900
        }
    );

    assert.throws(() => verificarAccessToken(token), {
        codigo: 'TOKEN_INVALIDO'
    });
});

test('Rechaza tokens expirados', () => {
    const token = jwt.sign(
        {
            sid: '1',
            tipo: 'access'
        },
        Buffer.from('ab'.repeat(64), 'hex'),
        {
            algorithm: 'HS256',
            subject: '1',
            issuer: 'hospital-lorenzo-backend',
            audience: 'hospital-lorenzo-clientes',
            expiresIn: -1
        }
    );

    assert.throws(() => verificarAccessToken(token), {
        codigo: 'TOKEN_INVALIDO'
    });
});

test('Genera refresh tokens con el formato correcto', () => {
    const token = generarRefreshToken();

    assert.match(token, /^[a-f0-9]{128}$/);
});

test('Genera refresh tokens diferentes', () => {
    assert.notEqual(generarRefreshToken(), generarRefreshToken());
});

test('Genera hashes SHA-256 correctamente', () => {
    const token = generarRefreshToken();
    const hash = generarHashToken(token);

    assert.match(hash, /^[a-f0-9]{64}$/);
    assert.notEqual(hash, token);
});

test('El mismo refresh token genera el mismo hash', () => {
    const token = generarRefreshToken();

    assert.equal(generarHashToken(token), generarHashToken(token));
});
