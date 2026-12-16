import jwt from 'jsonwebtoken';
import { randomBytes, createHash, randomUUID } from 'node:crypto';

import { env } from '../config/env.js';
import { AppError } from '../errors/app.error.js';

const claveFirma = Buffer.from(env.JWT_ACCESS_SECRET, 'hex');

export const generarAccessToken = (usuarioId, sesionId, expiracionSesion) => {
    const segundosRestantes = Math.floor(
        (new Date(expiracionSesion).getTime() - Date.now()) / 1000
    );

    if (!Number.isFinite(segundosRestantes) || segundosRestantes <= 0) {
        throw new AppError('La sesion ha expirado', 401, 'SESION_INVALIDA');
    }

    const duracion = Math.min(env.JWT_ACCESS_TTL_SECONDS, segundosRestantes);

    return jwt.sign(
        {
            sid: String(sesionId),
            tipo: 'access'
        },
        claveFirma,
        {
            algorithm: 'HS256',
            subject: String(usuarioId),
            issuer: env.JWT_ISSUER,
            audience: env.JWT_AUDIENCE,
            expiresIn: duracion,
            jwtid: randomUUID()
        }
    );
};

export const verificarAccessToken = token => {
    try {
        const datos = jwt.verify(token, claveFirma, {
            algorithms: ['HS256'],
            issuer: env.JWT_ISSUER,
            audience: env.JWT_AUDIENCE
        });

        if (
            datos.tipo !== 'access' ||
            typeof datos.sub !== 'string' ||
            typeof datos.sid !== 'string' ||
            !/^[1-9]\d*$/.test(datos.sub) ||
            !/^[1-9]\d*$/.test(datos.sid) ||
            !Number.isInteger(datos.exp)
        ) {
            throw new Error('Contenido del token incorrecto');
        }

        return datos;
    } catch {
        throw new AppError('Token invalido o expirado', 401, 'TOKEN_INVALIDO');
    }
};

export const generarRefreshToken = () => {
    return randomBytes(64).toString('hex');
};

export const generarHashToken = token => {
    return createHash('sha256').update(token, 'utf8').digest('hex');
};
