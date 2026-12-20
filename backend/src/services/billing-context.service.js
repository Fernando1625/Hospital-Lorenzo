import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import { buscarPacienteFacturacion } from '../repositories/billing.repository.js';

import * as repositorio from '../repositories/billing-context.repository.js';

const verificarPermisos = async (usuarioId, sesionId, cliente) => {
    const usuario = await bloquearUsuario(usuarioId, cliente);

    if (
        !usuario ||
        !usuario.estado ||
        ![ROLES.ADMINISTRADOR, ROLES.FACTURACION].includes(usuario.rol)
    ) {
        throw new AppError(
            'No tiene permisos para realizar esta operacion',
            403,
            'ACCESO_DENEGADO'
        );
    }

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (!sesion) {
        throw new AppError('Sesion no valida', 401, 'SESION_INVALIDA');
    }
};

export const consultarPacientes = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, cliente);

        const resultado = await repositorio.listarPacientesFacturacion(datos, cliente);

        await repositorio.registrarAuditoriaConsulta(
            usuarioId,
            null,
            'CONSULTAR_PACIENTES_FACTURACION',
            cliente
        );

        return resultado;
    });
};

export const consultarAtenciones = async (pacienteId, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, cliente);

        const paciente = await buscarPacienteFacturacion(pacienteId, cliente);

        if (!paciente) {
            throw new AppError('Paciente no encontrado', 404, 'PACIENTE_NO_ENCONTRADO');
        }

        if (!paciente.estado) {
            throw new AppError('El paciente se encuentra inactivo', 409, 'PACIENTE_INACTIVO');
        }

        const resultado = await repositorio.listarAtencionesFacturables(pacienteId, datos, cliente);

        await repositorio.registrarAuditoriaConsulta(
            usuarioId,
            pacienteId,
            'CONSULTAR_ATENCIONES_FACTURABLES',
            cliente
        );

        return resultado;
    });
};
