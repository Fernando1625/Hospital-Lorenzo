import { ROLES } from '../constants/roles.js';

import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import * as repositorio from '../repositories/audit.repository.js';

export const consultarAuditoria = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        const usuario = await bloquearUsuario(usuarioId, cliente);

        const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

        if (!usuario || !usuario.estado || !sesion || usuario.rol !== ROLES.ADMINISTRADOR) {
            throw new AppError(
                'No tiene permisos para consultar la auditoria',
                403,
                'ACCESO_DENEGADO'
            );
        }

        const registros = await repositorio.listarAuditoria(datos, cliente);

        const hayMas = registros.length > datos.limite;

        const eventos = registros.slice(0, datos.limite);

        const siguienteCursor = hayMas ? eventos[eventos.length - 1].id : null;

        await repositorio.registrarConsultaAuditoria(usuarioId, cliente);

        return {
            eventos,

            paginacion: {
                limite: datos.limite,
                hayMas,
                siguienteCursor
            }
        };
    });
};
