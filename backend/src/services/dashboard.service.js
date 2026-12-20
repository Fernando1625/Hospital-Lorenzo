import { ROLES } from '../constants/roles.js';

import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import { buscarSesionActiva } from '../repositories/auth.repository.js';

import * as repositorio from '../repositories/dashboard.repository.js';

export const obtenerResumenDashboard = async (usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await cliente.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');

        const usuario = await buscarSesionActiva(sesionId, usuarioId, cliente);

        if (!usuario || !usuario.estado) {
            throw new AppError('Sesion no valida', 401, 'SESION_INVALIDA');
        }

        const rol = usuario.rol;

        if (!Object.values(ROLES).includes(rol)) {
            throw new AppError(
                'No tiene permisos para consultar el dashboard',
                403,
                'ACCESO_DENEGADO'
            );
        }

        const fecha = await repositorio.obtenerFechaDashboard(cliente);

        const resultado = {
            rol,
            zonaHoraria: 'America/Guayaquil',
            ...fecha
        };

        const medicoUsuarioId = rol === ROLES.MEDICO ? usuarioId : null;

        if ([ROLES.ADMINISTRADOR, ROLES.RECEPCION, ROLES.MEDICO].includes(rol)) {
            resultado.pacientes = await repositorio.resumenPacientes(medicoUsuarioId, cliente);

            resultado.citas = await repositorio.resumenCitas(medicoUsuarioId, cliente);
        }

        if ([ROLES.ADMINISTRADOR, ROLES.RECEPCION].includes(rol)) {
            resultado.medicos = await repositorio.resumenMedicos(cliente);
        }

        if ([ROLES.ADMINISTRADOR, ROLES.MEDICO].includes(rol)) {
            resultado.atenciones = await repositorio.resumenAtenciones(medicoUsuarioId, cliente);
        }

        if ([ROLES.ADMINISTRADOR, ROLES.FACTURACION].includes(rol)) {
            resultado.facturacion = await repositorio.resumenFacturacion(cliente);

            resultado.comprobantes = await repositorio.resumenComprobantes(cliente);
        }

        return resultado;
    });
};
