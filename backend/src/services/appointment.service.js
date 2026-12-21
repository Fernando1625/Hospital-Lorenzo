import { ROLES } from '../constants/roles.js';
import { ESTADOS_CITA } from '../constants/appointment.states.js';

import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import * as repositorio from '../repositories/appointment.repository.js';

import * as pacientes from '../repositories/patient.repository.js';

import * as medicos from '../repositories/doctor.repository.js';

import * as horarios from '../repositories/schedule.repository.js';

import { verificarAccesoMedico, verificarGestionMedica } from './medical-access.service.js';

import {
    esTransicionValida,
    puedeReprogramarCita,
    citaEnFuturo,
    momentoCambioValido
} from '../utils/appointment.js';

import { obtenerDiaSemana, calcularHorariosDisponibles } from '../utils/schedule.js';

const rolesConsulta = [ROLES.ADMINISTRADOR, ROLES.RECEPCION, ROLES.MEDICO];

const citaNoEncontrada = () => {
    return new AppError('Cita no encontrada', 404, 'CITA_NO_ENCONTRADA');
};

const obtenerFiltroMedico = usuario => {
    if (!rolesConsulta.includes(usuario?.rol)) {
        throw new AppError('No tiene permisos para consultar citas', 403, 'ACCESO_DENEGADO');
    }

    return usuario.rol === ROLES.MEDICO ? usuario.id : null;
};

const validarPaciente = paciente => {
    if (!paciente) {
        throw new AppError('Paciente no encontrado', 404, 'PACIENTE_NO_ENCONTRADO');
    }

    if (!paciente.estado) {
        throw new AppError('El paciente se encuentra inactivo', 409, 'PACIENTE_INACTIVO');
    }
};

const validarMedico = medico => {
    if (!medico) {
        throw new AppError('Medico no encontrado', 404, 'MEDICO_NO_ENCONTRADO');
    }

    if (!medico.estado) {
        throw new AppError('El medico se encuentra inactivo', 409, 'MEDICO_INACTIVO');
    }
};

const bloquearParticipantes = async (medicoId, pacienteId, cliente) => {
    const medico = await medicos.bloquearMedico(medicoId, cliente);

    validarMedico(medico);

    const paciente = await pacientes.bloquearPaciente(pacienteId, cliente);

    validarPaciente(paciente);

    return {
        medico,
        paciente
    };
};

const validarDatosCita = async (datos, cliente, excluirId = null) => {
    await bloquearParticipantes(datos.medicoId, datos.pacienteId, cliente);

    const especialidad = await repositorio.especialidadActiva(
        datos.medicoId,
        datos.especialidadId,
        cliente
    );

    if (!especialidad) {
        throw new AppError(
            'La especialidad no esta activa o asignada al medico',
            409,
            'ESPECIALIDAD_NO_DISPONIBLE'
        );
    }

    const tiempoLocal = await horarios.consultarTiempoLocal(cliente);

    if (!citaEnFuturo(datos, tiempoLocal)) {
        throw new AppError(
            'La cita debe programarse en una fecha y hora futura',
            422,
            'FECHA_HORA_PASADA'
        );
    }

    const dentroHorario = await repositorio.estaDentroHorario(datos, cliente);

    if (!dentroHorario) {
        throw new AppError(
            'La cita se encuentra fuera del horario medico',
            409,
            'FUERA_HORARIO_MEDICO'
        );
    }

    const conflictos = await repositorio.buscarConflictos(datos, cliente, excluirId);

    if (conflictos.conflictoMedico) {
        throw new AppError(
            'El medico tiene otra cita en ese horario',
            409,
            'CONFLICTO_CITA_MEDICO'
        );
    }

    if (conflictos.conflictoPaciente) {
        throw new AppError(
            'El paciente tiene otra cita en ese horario',
            409,
            'CONFLICTO_CITA_PACIENTE'
        );
    }
};

const obtenerRolesCambioEstado = estado => {
    switch (estado) {
        case ESTADOS_CITA.CONFIRMADA:
        case ESTADOS_CITA.CANCELADA:
            return [ROLES.ADMINISTRADOR, ROLES.RECEPCION];

        case ESTADOS_CITA.EN_ATENCION:
            return [ROLES.ADMINISTRADOR, ROLES.MEDICO];

        case ESTADOS_CITA.NO_ASISTIO:
            return [ROLES.ADMINISTRADOR, ROLES.RECEPCION, ROLES.MEDICO];

        default:
            throw new AppError(
                'El estado solicitado no puede modificarse por esta operacion',
                422,
                'ESTADO_CITA_INVALIDO'
            );
    }
};

export const listarCitas = async (filtros, usuario) => {
    const medicoUsuarioId = obtenerFiltroMedico(usuario);

    const [citas, total] = await Promise.all([
        repositorio.listarCitas(filtros, medicoUsuarioId),
        repositorio.contarCitas(filtros, medicoUsuarioId)
    ]);

    return {
        citas,

        paginacion: {
            pagina: filtros.pagina,
            limite: filtros.limite,
            total,
            totalPaginas: Math.ceil(total / filtros.limite)
        }
    };
};

export const obtenerCita = async (id, usuario) => {
    const medicoUsuarioId = obtenerFiltroMedico(usuario);

    const cita = await repositorio.buscarCita(id, undefined, medicoUsuarioId);

    if (!cita) {
        throw citaNoEncontrada();
    }

    return cita;
};

export const registrarCita = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        await validarDatosCita(datos, cliente);

        const cita = await repositorio.crearCita(datos, cliente);

        await repositorio.registrarAuditoriaCita(usuarioId, cita.id, 'CREAR_CITA', cliente);

        return cita;
    });
};

export const reprogramarCita = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarGestionMedica(usuarioId, sesionId, cliente);

        const cita = await repositorio.bloquearCita(id, cliente);

        if (!cita) {
            throw citaNoEncontrada();
        }

        if (!puedeReprogramarCita(cita.estado)) {
            throw new AppError(
                'La cita no se puede reprogramar en su estado actual',
                409,
                'CITA_NO_REPROGRAMABLE'
            );
        }

        await validarDatosCita(datos, cliente, id);

        const actualizada = await repositorio.reprogramarCita(id, datos, cliente);

        await repositorio.registrarAuditoriaCita(usuarioId, id, 'REPROGRAMAR_CITA', cliente);

        return actualizada;
    });
};

export const cambiarEstadoCita = async (id, nuevoEstado, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        const usuario = await verificarAccesoMedico(
            usuarioId,
            sesionId,
            cliente,
            obtenerRolesCambioEstado(nuevoEstado)
        );

        const cita = await repositorio.bloquearCita(id, cliente);

        if (!cita) {
            throw citaNoEncontrada();
        }

        const medico = await medicos.bloquearMedico(cita.medicoId, cliente);

        if (
            usuario.rol === ROLES.MEDICO &&
            (!medico || !medico.estado || medico.usuarioId !== usuarioId)
        ) {
            throw citaNoEncontrada();
        }

        if (!esTransicionValida(cita.estado, nuevoEstado)) {
            throw new AppError(
                'La transicion de estado no esta permitida',
                409,
                'TRANSICION_CITA_INVALIDA'
            );
        }

        if (nuevoEstado === ESTADOS_CITA.EN_ATENCION) {
            validarMedico(medico);

            const paciente = await pacientes.bloquearPaciente(cita.pacienteId, cliente);

            validarPaciente(paciente);
        }

        const tiempoLocal = await horarios.consultarTiempoLocal(cliente);

        if (!momentoCambioValido(cita, nuevoEstado, tiempoLocal)) {
            throw new AppError(
                'No se puede realizar el cambio de estado en este momento',
                409,
                'MOMENTO_CITA_INVALIDO'
            );
        }

        const actualizada = await repositorio.actualizarEstado(id, nuevoEstado, cliente);

        const acciones = {
            [ESTADOS_CITA.CONFIRMADA]: 'CONFIRMAR_CITA',

            [ESTADOS_CITA.CANCELADA]: 'CANCELAR_CITA',

            [ESTADOS_CITA.EN_ATENCION]: 'INICIAR_ATENCION',

            [ESTADOS_CITA.NO_ASISTIO]: 'REGISTRAR_INASISTENCIA'
        };

        await repositorio.registrarAuditoriaCita(usuarioId, id, acciones[nuevoEstado], cliente);

        return actualizada;
    });
};

export const consultarDisponibilidadCita = async datos => {
    return ejecutarTransaccion(async cliente => {
        await bloquearParticipantes(datos.medicoId, datos.pacienteId, cliente);

        if (datos.citaId !== undefined) {
            const cita = await repositorio.buscarCita(datos.citaId, cliente);

            if (!cita) {
                throw citaNoEncontrada();
            }

            if (!puedeReprogramarCita(cita.estado)) {
                throw new AppError(
                    'La cita no permite reprogramacion',
                    409,
                    'CITA_NO_REPROGRAMABLE'
                );
            }
        }

        const tiempoLocal = await horarios.consultarTiempoLocal(cliente);

        if (datos.fecha < tiempoLocal.fecha) {
            throw new AppError(
                'No se puede consultar disponibilidad en fechas pasadas',
                422,
                'FECHA_PASADA'
            );
        }

        const diaSemana = obtenerDiaSemana(datos.fecha);

        const jornadas = (await horarios.listarHorarios(datos.medicoId, cliente)).filter(
            horario => horario.diaSemana === diaSemana
        );

        const intervalosOcupados = await repositorio.listarIntervalosOcupados(
            datos.medicoId,
            datos.pacienteId,
            datos.fecha,
            cliente,
            datos.citaId ?? null
        );

        const horaActual = datos.fecha === tiempoLocal.fecha ? tiempoLocal.hora : null;

        return {
            medicoId: datos.medicoId,
            pacienteId: datos.pacienteId,
            fecha: datos.fecha,
            diaSemana,
            duracionCita: 30,

            horariosDisponibles: calcularHorariosDisponibles(
                jornadas,
                intervalosOcupados,
                horaActual
            )
        };
    });
};
