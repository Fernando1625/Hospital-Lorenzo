import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';
import { ejecutarTransaccion } from '../database/transaction.js';

import * as repositorio from '../repositories/patient.repository.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

const pacienteNoEncontrado = () => {
    return new AppError('Paciente no encontrado', 404, 'PACIENTE_NO_ENCONTRADO');
};

const verificarPermisos = async (usuarioId, sesionId, cliente) => {
    const usuario = await bloquearUsuario(usuarioId, cliente);

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (
        !usuario ||
        !usuario.estado ||
        !sesion ||
        ![ROLES.ADMINISTRADOR, ROLES.RECEPCION].includes(usuario.rol)
    ) {
        throw new AppError(
            'No tiene permisos para realizar esta operacion',
            403,
            'ACCESO_DENEGADO'
        );
    }
};

const obtenerFiltroMedico = usuario => {
    return usuario.rol === ROLES.MEDICO ? usuario.id : null;
};

export const listarPacientes = async (datos, usuario) => {
    const desplazamiento = (datos.pagina - 1) * datos.limite;

    const medicoUsuarioId = obtenerFiltroMedico(usuario);

    const [pacientes, total] = await Promise.all([
        repositorio.listarPacientes(
            datos.buscar,
            datos.estado,
            medicoUsuarioId,
            datos.limite,
            desplazamiento
        ),
        repositorio.contarPacientes(datos.buscar, datos.estado, medicoUsuarioId)
    ]);

    return {
        pacientes,

        paginacion: {
            pagina: datos.pagina,
            limite: datos.limite,
            total,
            totalPaginas: Math.ceil(total / datos.limite)
        }
    };
};

export const obtenerPaciente = async (id, usuario) => {
    const paciente = await repositorio.buscarPaciente(id, undefined, obtenerFiltroMedico(usuario));

    if (!paciente) {
        throw pacienteNoEncontrado();
    }

    return paciente;
};

export const registrarPaciente = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, cliente);

        const paciente = await repositorio.crearPaciente(datos, cliente);

        await repositorio.registrarAuditoriaPaciente(
            usuarioId,
            paciente.id,
            'CREAR_PACIENTE',
            cliente
        );

        return paciente;
    });
};

export const modificarPaciente = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, cliente);

        const paciente = await repositorio.bloquearPaciente(id, cliente);

        if (!paciente) {
            throw pacienteNoEncontrado();
        }

        const actualizado = await repositorio.actualizarPaciente(id, datos, cliente);

        await repositorio.registrarAuditoriaPaciente(usuarioId, id, 'ACTUALIZAR_PACIENTE', cliente);

        return actualizado;
    });
};

export const cambiarEstadoPaciente = async (id, estado, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, cliente);

        const paciente = await repositorio.bloquearPaciente(id, cliente);

        if (!paciente) {
            throw pacienteNoEncontrado();
        }

        if (paciente.estado === estado) {
            return paciente;
        }

        if (!estado && (await repositorio.tieneCitasPendientes(id, cliente))) {
            throw new AppError(
                'El paciente tiene citas pendientes',
                409,
                'PACIENTE_CON_CITAS_PENDIENTES'
            );
        }

        const actualizado = await repositorio.actualizarEstado(id, estado, cliente);

        await repositorio.registrarAuditoriaPaciente(
            usuarioId,
            id,
            estado ? 'ACTIVAR_PACIENTE' : 'DESACTIVAR_PACIENTE',
            cliente
        );

        return actualizado;
    });
};
