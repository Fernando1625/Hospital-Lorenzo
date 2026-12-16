import { env } from '../config/env.js';
import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';
import { ejecutarTransaccion } from '../database/transaction.js';
import { generarHashContrasena } from '../utils/password.js';

import * as repositorio from '../repositories/user.repository.js';

import {
    actualizarContrasena,
    revocarSesionesUsuario,
    buscarSesionActiva
} from '../repositories/auth.repository.js';

const usuarioNoEncontrado = () => {
    return new AppError('Usuario no encontrado', 404, 'USUARIO_NO_ENCONTRADO');
};

const verificarAdministrador = async (administradorId, sesionId, cliente) => {
    const administrador = await repositorio.bloquearUsuario(administradorId, cliente);

    const sesion = await buscarSesionActiva(sesionId, administradorId, cliente);

    if (
        !administrador ||
        !administrador.estado ||
        administrador.rol !== ROLES.ADMINISTRADOR ||
        !sesion
    ) {
        throw new AppError(
            'No tiene permisos para realizar esta operacion',
            403,
            'ACCESO_DENEGADO'
        );
    }
};

const protegerUltimoAdministrador = async (usuario, cliente) => {
    if (usuario.rol === ROLES.ADMINISTRADOR && usuario.estado) {
        const total = await repositorio.contarAdministradoresActivos(cliente);

        if (total <= 1) {
            throw new AppError(
                'Debe existir al menos un administrador activo',
                409,
                'ULTIMO_ADMINISTRADOR'
            );
        }
    }
};

export const listarUsuarios = async datos => {
    const desplazamiento = (datos.pagina - 1) * datos.limite;

    const [usuarios, total] = await Promise.all([
        repositorio.listarUsuarios(datos.buscar, datos.limite, desplazamiento),
        repositorio.contarUsuarios(datos.buscar)
    ]);

    return {
        usuarios,
        paginacion: {
            pagina: datos.pagina,
            limite: datos.limite,
            total,
            totalPaginas: Math.ceil(total / datos.limite)
        }
    };
};

export const obtenerUsuario = async id => {
    const usuario = await repositorio.buscarUsuario(id);

    if (!usuario) {
        throw usuarioNoEncontrado();
    }

    return usuario;
};

export const obtenerRoles = async () => {
    return repositorio.listarRoles();
};

export const registrarUsuario = async (datos, administradorId, sesionId) => {
    const hash = await generarHashContrasena(datos.contrasena, env.BCRYPT_ROUNDS);

    return ejecutarTransaccion(async cliente => {
        await repositorio.bloquearAdministracion(cliente);

        await verificarAdministrador(administradorId, sesionId, cliente);

        const rol = await repositorio.buscarRol(datos.rol, cliente);

        if (!rol) {
            throw new AppError('Rol no encontrado', 422, 'ROL_INVALIDO');
        }

        const usuario = await repositorio.crearUsuario(datos, rol.id, hash, cliente);

        await repositorio.registrarAuditoriaUsuario(
            administradorId,
            usuario.id,
            'CREAR_USUARIO',
            cliente
        );

        return usuario;
    });
};

export const modificarUsuario = async (id, datos, administradorId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await repositorio.bloquearAdministracion(cliente);

        await verificarAdministrador(administradorId, sesionId, cliente);

        const usuario = await repositorio.bloquearUsuario(id, cliente);

        if (!usuario) {
            throw usuarioNoEncontrado();
        }

        const cambioRol = usuario.rol !== datos.rol;

        if (cambioRol) {
            await protegerUltimoAdministrador(usuario, cliente);

            if (String(id) === String(administradorId)) {
                throw new AppError('No puede modificar su propio rol', 409, 'CAMBIO_ROL_PROPIO');
            }

            if (
                datos.rol !== ROLES.MEDICO &&
                (await repositorio.tieneMedicoAsociado(id, cliente))
            ) {
                throw new AppError('El usuario tiene un medico asociado', 409, 'MEDICO_ASOCIADO');
            }
        }

        const rol = await repositorio.buscarRol(datos.rol, cliente);

        if (!rol) {
            throw new AppError('Rol no encontrado', 422, 'ROL_INVALIDO');
        }

        const actualizado = await repositorio.actualizarUsuario(id, datos, rol.id, cliente);

        if (cambioRol) {
            await revocarSesionesUsuario(id, cliente);
        }

        await repositorio.registrarAuditoriaUsuario(
            administradorId,
            id,
            'ACTUALIZAR_USUARIO',
            cliente
        );

        return actualizado;
    });
};

export const cambiarEstadoUsuario = async (id, estado, administradorId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await repositorio.bloquearAdministracion(cliente);

        await verificarAdministrador(administradorId, sesionId, cliente);

        const usuario = await repositorio.bloquearUsuario(id, cliente);

        if (!usuario) {
            throw usuarioNoEncontrado();
        }

        if (usuario.estado === estado) {
            return usuario;
        }

        if (!estado) {
            await protegerUltimoAdministrador(usuario, cliente);

            if (String(id) === String(administradorId)) {
                throw new AppError(
                    'No puede desactivar su propia cuenta',
                    409,
                    'DESACTIVACION_PROPIA'
                );
            }
        }

        const actualizado = await repositorio.actualizarEstado(id, estado, cliente);

        if (!estado) {
            await revocarSesionesUsuario(id, cliente);
        }

        await repositorio.registrarAuditoriaUsuario(
            administradorId,
            id,
            estado ? 'ACTIVAR_USUARIO' : 'DESACTIVAR_USUARIO',
            cliente
        );

        return actualizado;
    });
};

export const restablecerContrasena = async (id, nuevaContrasena, administradorId, sesionId) => {
    if (String(id) === String(administradorId)) {
        throw new AppError(
            'Utilice la opcion de cambio de contrasena personal',
            409,
            'CAMBIO_CONTRASENA_PROPIA'
        );
    }

    const hash = await generarHashContrasena(nuevaContrasena, env.BCRYPT_ROUNDS);

    return ejecutarTransaccion(async cliente => {
        await repositorio.bloquearAdministracion(cliente);

        await verificarAdministrador(administradorId, sesionId, cliente);

        const usuario = await repositorio.bloquearUsuario(id, cliente);

        if (!usuario) {
            throw usuarioNoEncontrado();
        }

        await actualizarContrasena(id, hash, cliente);

        await revocarSesionesUsuario(id, cliente);

        await repositorio.registrarAuditoriaUsuario(
            administradorId,
            id,
            'RESTABLECER_CONTRASENA',
            cliente
        );
    });
};
