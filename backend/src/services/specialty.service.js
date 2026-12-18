import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import * as repositorio from '../repositories/specialty.repository.js';

import { verificarGestionMedica } from './medical-access.service.js';

const especialidadNoEncontrada = () => {
    return new AppError('Especialidad no encontrada', 404, 'ESPECIALIDAD_NO_ENCONTRADA');
};

export const listarEspecialidades = async () => {
    return repositorio.listarEspecialidades();
};

export const obtenerEspecialidad = async id => {
    const especialidad = await repositorio.buscarEspecialidad(id);

    if (!especialidad) {
        throw especialidadNoEncontrada();
    }

    return especialidad;
};

export const registrarEspecialidad = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente, true);

        const especialidad = await repositorio.crearEspecialidad(datos, cliente);

        await repositorio.registrarAuditoriaEspecialidad(
            usuarioId,
            especialidad.id,
            'CREAR_ESPECIALIDAD',
            cliente
        );

        return especialidad;
    });
};

export const modificarEspecialidad = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente, true);

        const especialidad = await repositorio.bloquearEspecialidad(id, cliente);

        if (!especialidad) {
            throw especialidadNoEncontrada();
        }

        const actualizada = await repositorio.actualizarEspecialidad(id, datos, cliente);

        await repositorio.registrarAuditoriaEspecialidad(
            usuarioId,
            id,
            'ACTUALIZAR_ESPECIALIDAD',
            cliente
        );

        return actualizada;
    });
};

export const cambiarEstadoEspecialidad = async (id, estado, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente, true);

        const especialidad = await repositorio.bloquearEspecialidad(id, cliente);

        if (!especialidad) {
            throw especialidadNoEncontrada();
        }

        if (especialidad.estado === estado) {
            return especialidad;
        }

        if (!estado) {
            if (await repositorio.tieneCitasPendientes(id, cliente)) {
                throw new AppError(
                    'La especialidad tiene citas pendientes',
                    409,
                    'ESPECIALIDAD_CON_CITAS_PENDIENTES'
                );
            }

            if (await repositorio.tieneMedicosActivos(id, cliente)) {
                throw new AppError(
                    'La especialidad tiene medicos activos asociados',
                    409,
                    'ESPECIALIDAD_CON_MEDICOS_ACTIVOS'
                );
            }
        }

        const actualizada = await repositorio.actualizarEstado(id, estado, cliente);

        await repositorio.registrarAuditoriaEspecialidad(
            usuarioId,
            id,
            estado ? 'ACTIVAR_ESPECIALIDAD' : 'DESACTIVAR_ESPECIALIDAD',
            cliente
        );

        return actualizada;
    });
};
