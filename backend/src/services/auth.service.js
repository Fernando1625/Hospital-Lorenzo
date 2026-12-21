import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

import { env } from '../config/env.js';
import { AppError } from '../errors/app.error.js';
import { ejecutarTransaccion } from '../database/transaction.js';

import * as repositorio from '../repositories/auth.repository.js';

import { generarHashContrasena, verificarContrasena } from '../utils/password.js';

import {
    generarAccessToken,
    verificarAccessToken,
    generarRefreshToken,
    generarHashToken
} from '../utils/token.js';

let promesaHashFicticio;

const obtenerHashFicticio = () => {
    promesaHashFicticio ??= bcrypt.hash(randomBytes(32).toString('hex'), env.BCRYPT_ROUNDS);

    return promesaHashFicticio;
};

const errorCredenciales = () => {
    return new AppError('Credenciales incorrectas', 401, 'CREDENCIALES_INVALIDAS');
};

const errorSesion = () => {
    return new AppError('Sesion invalida o expirada', 401, 'SESION_INVALIDA');
};

const obtenerUsuarioPublico = usuario => ({
    id: usuario.id,
    nombres: usuario.nombres,
    apellidos: usuario.apellidos,
    nombreUsuario: usuario.nombre_usuario,
    correo: usuario.correo,
    rol: usuario.rol,
    estado: usuario.estado
});

const generarRespuestaSesion = (usuario, sesion, refreshToken) => {
    return {
        usuario: obtenerUsuarioPublico(usuario),

        accessToken: generarAccessToken(usuario.id, sesion.id, sesion.expira_en),

        refreshToken,

        tipoToken: 'Bearer',

        expiraSesion: new Date(sesion.expira_en).toISOString()
    };
};

export const iniciarSesion = async datos => {
    const usuario = await repositorio.buscarUsuarioPorIdentificador(datos.identificador);

    const hash = usuario?.contrasena_hash ?? (await obtenerHashFicticio());

    const contrasenaCorrecta = await verificarContrasena(datos.contrasena, hash);

    if (!usuario || !usuario.estado || !contrasenaCorrecta) {
        await repositorio.registrarAuditoria(usuario?.id ?? null, 'LOGIN', 'FALLIDO');

        throw errorCredenciales();
    }

    return ejecutarTransaccion(async cliente => {
        const usuarioActual = await repositorio.bloquearUsuario(usuario.id, cliente);

        if (
            !usuarioActual ||
            !usuarioActual.estado ||
            usuarioActual.contrasena_hash !== usuario.contrasena_hash
        ) {
            throw errorCredenciales();
        }

        const refreshToken = generarRefreshToken();

        const sesion = await repositorio.crearSesion(
            usuarioActual.id,
            generarHashToken(refreshToken),
            env.AUTH_SESSION_TTL_SECONDS,
            cliente
        );

        await repositorio.registrarAuditoria(usuarioActual.id, 'LOGIN', 'EXITOSO', cliente);

        return generarRespuestaSesion(usuarioActual, sesion, refreshToken);
    });
};

export const renovarSesion = async refreshToken => {
    const tokenHash = generarHashToken(refreshToken);

    const sesionInicial = await repositorio.buscarSesionPorHash(tokenHash);

    if (!sesionInicial) {
        throw errorSesion();
    }

    return ejecutarTransaccion(async cliente => {
        const usuario = await repositorio.bloquearUsuario(sesionInicial.usuario_id, cliente);

        if (!usuario || !usuario.estado) {
            throw errorSesion();
        }

        const sesion = await repositorio.bloquearSesionPorHash(tokenHash, cliente);

        if (!sesion || sesion.usuario_id !== usuario.id) {
            throw errorSesion();
        }

        const nuevoRefreshToken = generarRefreshToken();

        const sesionActualizada = await repositorio.actualizarTokenSesion(
            sesion.id,
            generarHashToken(nuevoRefreshToken),
            cliente
        );

        if (!sesionActualizada) {
            throw errorSesion();
        }

        await repositorio.registrarAuditoria(usuario.id, 'REFRESH', 'EXITOSO', cliente);

        return generarRespuestaSesion(usuario, sesionActualizada, nuevoRefreshToken);
    });
};

export const obtenerUsuarioAutenticado = async accessToken => {
    const datos = verificarAccessToken(accessToken);

    const usuario = await repositorio.buscarSesionActiva(datos.sid, datos.sub);

    if (!usuario) {
        throw errorSesion();
    }

    return {
        usuario: obtenerUsuarioPublico(usuario),
        sesionId: usuario.sesion_id
    };
};

export const cerrarSesion = async (usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await repositorio.bloquearUsuario(usuarioId, cliente);

        await repositorio.revocarSesion(sesionId, usuarioId, cliente);

        await repositorio.registrarAuditoria(usuarioId, 'LOGOUT', 'EXITOSO', cliente);
    });
};

export const cambiarContrasena = async (usuarioId, datos) => {
    const usuario = await repositorio.buscarUsuarioPorId(usuarioId);

    if (!usuario || !usuario.estado) {
        throw errorSesion();
    }

    const contrasenaCorrecta = await verificarContrasena(
        datos.contrasenaActual,
        usuario.contrasena_hash
    );

    if (!contrasenaCorrecta) {
        throw errorCredenciales();
    }

    const nuevoHash = await generarHashContrasena(datos.nuevaContrasena, env.BCRYPT_ROUNDS);

    return ejecutarTransaccion(async cliente => {
        const usuarioActual = await repositorio.bloquearUsuario(usuarioId, cliente);

        if (
            !usuarioActual ||
            !usuarioActual.estado ||
            usuarioActual.contrasena_hash !== usuario.contrasena_hash
        ) {
            throw errorCredenciales();
        }

        await repositorio.actualizarContrasena(usuarioId, nuevoHash, cliente);

        await repositorio.revocarSesionesUsuario(usuarioId, cliente);

        await repositorio.registrarAuditoria(usuarioId, 'CAMBIO_CONTRASENA', 'EXITOSO', cliente);
    });
};
