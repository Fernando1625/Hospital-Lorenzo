import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import * as repositorio from '../repositories/schedule.repository.js';

import * as medicos from '../repositories/doctor.repository.js';

import { verificarGestionMedica } from './medical-access.service.js';

import { obtenerDiaSemana, calcularHorariosDisponibles } from '../utils/schedule.js';

const horarioNoEncontrado = () => {
    return new AppError('Horario no encontrado', 404, 'HORARIO_NO_ENCONTRADO');
};

const validarMedico = (medico, exigirActivo = true) => {
    if (!medico) {
        throw new AppError('Medico no encontrado', 404, 'MEDICO_NO_ENCONTRADO');
    }

    if (exigirActivo && !medico.estado) {
        throw new AppError('El medico se encuentra inactivo', 409, 'MEDICO_INACTIVO');
    }
};

const validarConflicto = async (medicoId, datos, cliente, excluirId = null) => {
    const existe = await repositorio.existeConflicto(medicoId, datos, cliente, excluirId);

    if (existe) {
        throw new AppError(
            'Existe un horario superpuesto para el medico',
            409,
            'HORARIO_SUPERPUESTO'
        );
    }
};

const bloquearHorarioMedico = async (id, cliente, exigirActivo = true) => {
    const horario = await repositorio.buscarHorario(id, cliente);

    if (!horario) {
        throw horarioNoEncontrado();
    }

    const medico = await medicos.bloquearMedico(horario.medicoId, cliente);

    validarMedico(medico, exigirActivo);

    const bloqueado = await repositorio.bloquearHorario(id, cliente);

    if (!bloqueado) {
        throw horarioNoEncontrado();
    }

    return bloqueado;
};

const verificarCoberturaCitas = async (horarioAnterior, cliente) => {
    const existenCitas = await repositorio.tieneCitasSinCobertura(horarioAnterior, cliente);

    if (existenCitas) {
        throw new AppError(
            'La operacion dejaria citas pendientes sin cobertura',
            409,
            'HORARIO_CON_CITAS_PENDIENTES'
        );
    }
};

export const listarHorarios = async medicoId => {
    const medico = await medicos.buscarMedico(medicoId);

    validarMedico(medico, false);

    return repositorio.listarHorarios(medicoId);
};

export const obtenerHorario = async id => {
    const horario = await repositorio.buscarHorario(id);

    if (!horario) {
        throw horarioNoEncontrado();
    }

    return horario;
};

export const registrarHorario = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        const medico = await medicos.bloquearMedico(datos.medicoId, cliente);

        validarMedico(medico);

        await validarConflicto(datos.medicoId, datos, cliente);

        const horario = await repositorio.crearHorario(datos, cliente);

        await repositorio.registrarAuditoriaHorario(
            usuarioId,
            horario.id,
            'CREAR_HORARIO',
            cliente
        );

        return horario;
    });
};

export const modificarHorario = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        const horario = await bloquearHorarioMedico(id, cliente);

        if (
            horario.diaSemana === datos.diaSemana &&
            horario.horaInicio === datos.horaInicio &&
            horario.horaFin === datos.horaFin
        ) {
            return horario;
        }

        await validarConflicto(horario.medicoId, datos, cliente, id);

        const actualizado = await repositorio.actualizarHorario(id, datos, cliente);

        await verificarCoberturaCitas(horario, cliente);

        await repositorio.registrarAuditoriaHorario(usuarioId, id, 'ACTUALIZAR_HORARIO', cliente);

        return actualizado;
    });
};

export const eliminarHorario = async (id, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        const horario = await bloquearHorarioMedico(id, cliente, false);

        const eliminado = await repositorio.eliminarHorario(id, cliente);

        if (!eliminado) {
            throw horarioNoEncontrado();
        }

        await verificarCoberturaCitas(horario, cliente);

        await repositorio.registrarAuditoriaHorario(usuarioId, id, 'ELIMINAR_HORARIO', cliente);

        return {
            id,
            eliminado: true
        };
    });
};

export const consultarDisponibilidad = async datos => {
    return ejecutarTransaccion(async cliente => {
        const medico = await medicos.bloquearMedico(datos.medicoId, cliente);

        validarMedico(medico);

        const tiempoLocal = await repositorio.consultarTiempoLocal(cliente);

        if (datos.fecha < tiempoLocal.fecha) {
            throw new AppError(
                'No se puede consultar disponibilidad en fechas pasadas',
                422,
                'FECHA_PASADA'
            );
        }

        const diaSemana = obtenerDiaSemana(datos.fecha);

        const horarios = await repositorio.listarHorarios(datos.medicoId, cliente);

        const jornadas = horarios.filter(horario => horario.diaSemana === diaSemana);

        const citasOcupadas = await repositorio.listarCitasOcupadas(
            datos.medicoId,
            datos.fecha,
            cliente
        );

        const horaActual = datos.fecha === tiempoLocal.fecha ? tiempoLocal.hora : null;

        const horariosDisponibles = calcularHorariosDisponibles(
            jornadas,
            citasOcupadas,
            horaActual
        );

        return {
            medicoId: datos.medicoId,
            fecha: datos.fecha,
            diaSemana,
            duracionCita: 30,
            horariosDisponibles
        };
    });
};
