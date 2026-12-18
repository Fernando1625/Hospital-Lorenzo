import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import * as repositorio from '../repositories/doctor.repository.js';

import * as especialidades from '../repositories/specialty.repository.js';

import { bloquearUsuario } from '../repositories/user.repository.js';

import { verificarGestionMedica } from './medical-access.service.js';

const medicoNoEncontrado = () => {
    return new AppError('Medico no encontrado', 404, 'MEDICO_NO_ENCONTRADO');
};

const validarEspecialidades = async (ids, cliente) => {
    const registros = await especialidades.bloquearEspecialidades(ids, cliente);

    if (registros.length !== ids.length) {
        throw new AppError(
            'Una o varias especialidades no existen',
            422,
            'ESPECIALIDAD_NO_ENCONTRADA'
        );
    }

    if (registros.some(especialidad => !especialidad.estado)) {
        throw new AppError(
            'Una o varias especialidades estan inactivas',
            409,
            'ESPECIALIDAD_INACTIVA'
        );
    }
};

export const listarMedicos = async datos => {
    const desplazamiento = (datos.pagina - 1) * datos.limite;

    const [medicos, total] = await Promise.all([
        repositorio.listarMedicos(datos.buscar, datos.estado, datos.limite, desplazamiento),
        repositorio.contarMedicos(datos.buscar, datos.estado)
    ]);

    return {
        medicos,

        paginacion: {
            pagina: datos.pagina,
            limite: datos.limite,
            total,
            totalPaginas: Math.ceil(total / datos.limite)
        }
    };
};

export const obtenerMedico = async id => {
    const medico = await repositorio.buscarMedico(id);

    if (!medico) {
        throw medicoNoEncontrado();
    }

    return medico;
};

export const registrarMedico = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        await validarEspecialidades(datos.especialidadIds, cliente);

        const medicoId = await repositorio.crearMedico(datos, cliente);

        await repositorio.sincronizarEspecialidades(medicoId, datos.especialidadIds, cliente);

        await repositorio.registrarAuditoriaMedico(usuarioId, medicoId, 'CREAR_MEDICO', cliente);

        return repositorio.buscarMedico(medicoId, cliente);
    });
};

export const modificarMedico = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        const medico = await repositorio.bloquearMedico(id, cliente);

        if (!medico) {
            throw medicoNoEncontrado();
        }

        await validarEspecialidades(datos.especialidadIds, cliente);

        const tieneCitas = await repositorio.tieneCitasPendientes(
            id,
            cliente,
            datos.especialidadIds
        );

        if (tieneCitas) {
            throw new AppError(
                'No se pueden retirar especialidades con citas pendientes',
                409,
                'ESPECIALIDAD_CON_CITAS_PENDIENTES'
            );
        }

        await repositorio.actualizarMedico(id, datos, cliente);

        await repositorio.sincronizarEspecialidades(id, datos.especialidadIds, cliente);

        await repositorio.registrarAuditoriaMedico(usuarioId, id, 'ACTUALIZAR_MEDICO', cliente);

        return repositorio.buscarMedico(id, cliente);
    });
};

export const cambiarEstadoMedico = async (id, estado, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        const medico = await repositorio.bloquearMedico(id, cliente);

        if (!medico) {
            throw medicoNoEncontrado();
        }

        if (medico.estado === estado) {
            return medico;
        }

        if (!estado && (await repositorio.tieneCitasPendientes(id, cliente))) {
            throw new AppError(
                'El medico tiene citas pendientes',
                409,
                'MEDICO_CON_CITAS_PENDIENTES'
            );
        }

        if (estado) {
            if (medico.especialidadIds.length === 0) {
                throw new AppError(
                    'El medico debe tener una especialidad activa',
                    409,
                    'MEDICO_SIN_ESPECIALIDADES_ACTIVAS'
                );
            }

            await validarEspecialidades(medico.especialidadIds, cliente);
        }

        const actualizado = await repositorio.actualizarEstado(id, estado, cliente);

        await repositorio.registrarAuditoriaMedico(
            usuarioId,
            id,
            estado ? 'ACTIVAR_MEDICO' : 'DESACTIVAR_MEDICO',
            cliente
        );

        return actualizado;
    });
};

export const vincularUsuarioMedico = async (id, nuevoUsuarioId, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente, true);

        const medico = await repositorio.bloquearMedico(id, cliente);

        if (!medico) {
            throw medicoNoEncontrado();
        }

        if (medico.usuarioId === nuevoUsuarioId) {
            return medico;
        }

        if (medico.usuarioId !== null && (await repositorio.tieneCitasPendientes(id, cliente))) {
            throw new AppError(
                'No se puede cambiar la vinculacion con citas pendientes',
                409,
                'MEDICO_CON_CITAS_PENDIENTES'
            );
        }

        if (nuevoUsuarioId !== null) {
            const usuario = await bloquearUsuario(nuevoUsuarioId, cliente);

            if (!usuario) {
                throw new AppError('Usuario no encontrado', 404, 'USUARIO_NO_ENCONTRADO');
            }

            if (usuario.rol !== ROLES.MEDICO || !usuario.estado) {
                throw new AppError(
                    'El usuario debe estar activo y tener el rol Medico',
                    409,
                    'USUARIO_MEDICO_INVALIDO'
                );
            }

            const medicoAsociado = await repositorio.buscarMedicoPorUsuario(
                nuevoUsuarioId,
                cliente
            );

            if (medicoAsociado && medicoAsociado.id !== id) {
                throw new AppError(
                    'El usuario ya esta vinculado a otro medico',
                    409,
                    'USUARIO_YA_VINCULADO'
                );
            }
        }

        const actualizado = await repositorio.vincularUsuario(id, nuevoUsuarioId, cliente);

        await repositorio.registrarAuditoriaMedico(
            usuarioId,
            id,
            nuevoUsuarioId === null ? 'DESVINCULAR_USUARIO_MEDICO' : 'VINCULAR_USUARIO_MEDICO',
            cliente
        );

        return actualizado;
    });
};
