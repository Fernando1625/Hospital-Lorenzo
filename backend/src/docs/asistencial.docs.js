import { ROLES } from '../constants/roles.js';
import { ESTADOS_CITA } from '../constants/appointment.states.js';

import * as horarios from '../validators/schedule.validator.js';
import * as citas from '../validators/appointment.validator.js';
import * as historial from '../validators/clinical.validator.js';

import { operacion, referencia, parametrosDesde, objeto, lista, paginado } from './operaciones.js';

const id = { type: 'integer', minimum: 1 };
const texto = { type: 'string' };
const fecha = { type: 'string', format: 'date' };
const fechaHora = { type: 'string', format: 'date-time' };

const hora = {
    type: 'string',
    pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$'
};

const intervalo = {
    horaInicio: hora,
    horaFin: hora
};

const disponibilidad = {
    medicoId: id,
    fecha,
    diaSemana: {
        type: 'integer',
        minimum: 1,
        maximum: 7
    },
    duracionCita: {
        type: 'integer',
        const: 30
    },
    horariosDisponibles: lista(objeto(intervalo))
};

const camposClinicos = {
    sintomas: texto,
    diagnostico: texto,
    tratamiento: texto,
    observaciones: { type: ['string', 'null'] },
    temperatura: { type: ['number', 'null'] },
    presionArterial: { type: ['string', 'null'] },
    frecuenciaCardiaca: { type: ['integer', 'null'] },
    peso: { type: ['number', 'null'] },
    estatura: { type: ['number', 'null'] }
};

export const esquemasAsistenciales = {
    Horario: objeto({
        id,
        medicoId: id,

        diaSemana: {
            type: 'integer',
            minimum: 1,
            maximum: 7
        },

        ...intervalo
    }),

    DisponibilidadHorario: objeto(disponibilidad),

    DisponibilidadCita: objeto({
        ...disponibilidad,
        pacienteId: id
    }),

    Cita: objeto({
        id,
        pacienteId: id,
        medicoId: id,
        especialidadId: id,
        especialidad: texto,
        pacienteNombre: texto,
        medicoNombre: texto,
        fecha,
        ...intervalo,
        motivo: texto,

        estado: {
            type: 'string',
            enum: Object.values(ESTADOS_CITA)
        },

        creadoEn: fechaHora,
        actualizadoEn: fechaHora
    }),

    Atencion: objeto({
        id,
        pacienteId: id,
        medicoId: id,
        citaId: id,
        fechaAtencion: fechaHora,
        ...camposClinicos
    }),

    Rectificacion: objeto({
        id,
        atencionId: id,
        usuarioId: id,
        motivo: texto,

        datosRectificados: {
            type: 'object',
            properties: camposClinicos,
            minProperties: 1,
            additionalProperties: false
        },

        fechaRectificacion: fechaHora
    }),

    AntecedentesClinicos: objeto({
        id,
        pacienteId: id,
        medicoId: id,
        usuarioId: id,
        medicoNombre: texto,
        antecedentes: { type: ['string', 'null'] },
        alergias: { type: ['string', 'null'] },
        motivo: texto,
        fechaRegistro: fechaHora
    }),

    EstadoAntecedentes: objeto({
        actual: {
            anyOf: [referencia('AntecedentesClinicos'), { type: 'null' }]
        }
    }),

    HistorialPaciente: objeto({
        paciente: objeto({
            id,
            cedula: texto,
            nombres: texto,
            apellidos: texto,
            estado: { type: 'boolean' }
        }),

        atenciones: lista({
            allOf: [
                referencia('Atencion'),

                objeto({
                    cantidadRectificaciones: {
                        type: 'integer',
                        minimum: 0
                    }
                })
            ]
        }),

        paginacion: referencia('Paginacion')
    }),

    DetalleAtencion: objeto({
        atencion: referencia('Atencion'),
        original: referencia('Atencion'),
        rectificaciones: lista(referencia('Rectificacion'))
    })
};

const gestion = [ROLES.ADMINISTRADOR, ROLES.RECEPCION];

const consultaCitas = [...gestion, ROLES.MEDICO];

const consultaClinica = [ROLES.ADMINISTRADOR, ROLES.MEDICO];

const medico = [ROLES.MEDICO];

const idHorario = parametrosDesde(horarios.esquemaIdHorario, 'path');

const idCita = parametrosDesde(citas.esquemaIdCita, 'path');

const idAtencion = parametrosDesde(historial.esquemaIdAtencion, 'path');

const describir = (etiqueta, roles, opciones) =>
    operacion({
        ...opciones,

        etiqueta,

        descripcion: `Roles autorizados: ${roles.join(', ')}. ${opciones.descripcion ?? ''}`.trim(),

        errores: [403, ...(opciones.errores ?? [])]
    });

export const rutasAsistenciales = {
    '/horarios': {
        get: describir('Horarios', gestion, {
            resumen: 'Consultar horarios de un medico',
            parametros: parametrosDesde(horarios.esquemaConsultaHorarios),
            datos: lista(referencia('Horario')),
            errores: [404, 422]
        }),

        post: describir('Horarios', gestion, {
            resumen: 'Registrar horario',

            descripcion:
                'Dia 1 = lunes, dia 7 = domingo. La hora inicial debe ser anterior a la final. No admite horarios superpuestos.',

            esquema: horarios.esquemaCrearHorario,
            datos: referencia('Horario'),
            estado: 201,
            errores: [404, 409]
        })
    },

    '/horarios/disponibilidad': {
        get: describir('Horarios', gestion, {
            resumen: 'Consultar disponibilidad de un medico',

            descripcion:
                'Devuelve intervalos de 30 minutos sin citas ocupadas. No admite fechas pasadas.',

            parametros: parametrosDesde(horarios.esquemaDisponibilidadHorario),

            datos: referencia('DisponibilidadHorario'),
            errores: [404, 409, 422, 429]
        })
    },

    '/horarios/{id}': {
        get: describir('Horarios', gestion, {
            resumen: 'Consultar horario por ID',
            parametros: idHorario,
            datos: referencia('Horario'),
            errores: [404, 422]
        }),

        put: describir('Horarios', gestion, {
            resumen: 'Actualizar horario',

            descripcion: 'No permite cambiar el medico ni dejar citas pendientes sin cobertura.',

            parametros: idHorario,
            esquema: horarios.esquemaActualizarHorario,
            datos: referencia('Horario'),
            errores: [404, 409]
        }),

        delete: describir('Horarios', gestion, {
            resumen: 'Eliminar horario',

            descripcion: 'No permite dejar citas pendientes sin cobertura.',

            parametros: idHorario,

            datos: objeto({
                id,
                eliminado: {
                    type: 'boolean',
                    const: true
                }
            }),

            errores: [404, 409, 422]
        })
    },

    '/citas': {
        get: describir('Citas', consultaCitas, {
            resumen: 'Listar citas',

            descripcion: 'El medico solo consulta las citas de su propia cuenta.',

            parametros: parametrosDesde(citas.esquemaConsultaCitas),

            datos: paginado('citas', referencia('Cita')),
            errores: [422]
        }),

        post: describir('Citas', gestion, {
            resumen: 'Registrar cita',

            descripcion:
                'Debe tener 30 minutos de duracion, fecha y hora futuras, medico y paciente activos, especialidad disponible y no presentar conflictos.',

            esquema: citas.esquemaCrearCita,
            datos: referencia('Cita'),
            estado: 201,
            errores: [404, 409]
        })
    },

    '/citas/disponibilidad': {
        get: describir('Citas', gestion, {
            resumen: 'Consultar disponibilidad conjunta',

            descripcion:
                'Comprueba medico y paciente. El citaId es opcional para reprogramar una cita existente.',

            parametros: parametrosDesde(citas.esquemaDisponibilidadCita),

            datos: referencia('DisponibilidadCita'),
            errores: [404, 409, 422, 429]
        })
    },

    '/citas/{id}': {
        get: describir('Citas', consultaCitas, {
            resumen: 'Consultar cita por ID',

            descripcion: 'El medico solo accede a sus propias citas.',

            parametros: idCita,
            datos: referencia('Cita'),
            errores: [404, 422]
        }),

        put: describir('Citas', gestion, {
            resumen: 'Reprogramar cita',

            descripcion:
                'Solo citas programadas o confirmadas. La nueva cita debe respetar la jornada y la duracion de 30 minutos.',

            parametros: idCita,
            esquema: citas.esquemaReprogramarCita,
            datos: referencia('Cita'),
            errores: [404, 409]
        })
    },

    '/citas/{id}/estado': {
        patch: describir('Citas', consultaCitas, {
            resumen: 'Cambiar estado de cita',

            descripcion:
                'Confirmar y cancelar: Administrador o Recepcion. Iniciar atencion: Administrador o Medico. Registrar inasistencia: los tres roles. El medico solo gestiona sus citas. La cita se finaliza al registrar la atencion.',

            parametros: idCita,
            esquema: citas.esquemaEstadoCita,
            datos: referencia('Cita'),
            errores: [404, 409]
        })
    },

    '/historial/pacientes/{pacienteId}': {
        get: describir('Historial clinico', consultaClinica, {
            resumen: 'Consultar historial de un paciente',

            descripcion: 'El medico requiere una relacion clinica autorizada con el paciente.',

            parametros: [
                ...parametrosDesde(historial.esquemaIdHistorialPaciente, 'path'),

                ...parametrosDesde(historial.esquemaConsultaHistorial)
            ],

            datos: referencia('HistorialPaciente'),
            errores: [404, 422]
        })
    },

    '/historial/pacientes/{pacienteId}/antecedentes': {
        get: describir('Historial clinico', consultaClinica, {
            resumen: 'Consultar antecedentes medicos y alergias',
            descripcion:
                'Devuelve la version vigente o null si no hay registros. El medico requiere una relacion clinica autorizada.',
            parametros: parametrosDesde(historial.esquemaIdHistorialPaciente, 'path'),
            datos: referencia('EstadoAntecedentes'),
            errores: [404, 422]
        }),
        put: describir('Historial clinico', medico, {
            resumen: 'Actualizar antecedentes medicos y alergias',
            descripcion:
                'Guarda una nueva version sin alterar las anteriores ni las atenciones. Requiere motivo y el identificador de la version vigente (null para el primer registro).',
            parametros: parametrosDesde(historial.esquemaIdHistorialPaciente, 'path'),
            esquema: historial.esquemaActualizarAntecedentes,
            datos: referencia('EstadoAntecedentes'),
            errores: [404, 409, 422]
        })
    },

    '/historial/atenciones/{id}': {
        get: describir('Historial clinico', consultaClinica, {
            resumen: 'Consultar detalle de una atencion',

            descripcion: 'Incluye el registro original, el registro vigente y sus rectificaciones.',

            parametros: idAtencion,
            datos: referencia('DetalleAtencion'),
            errores: [404, 422]
        })
    },

    '/historial/atenciones': {
        post: describir('Historial clinico', medico, {
            resumen: 'Registrar atencion medica',

            descripcion:
                'Solo el medico asignado a una cita en estado En atencion. Registra la atencion y finaliza la cita en una transaccion.',

            esquema: historial.esquemaCrearAtencion,

            datos: objeto({
                atencion: referencia('Atencion'),

                cita: objeto({
                    id,
                    estado: {
                        type: 'string',
                        const: ESTADOS_CITA.ATENDIDA
                    }
                })
            }),

            estado: 201,
            errores: [404, 409]
        })
    },

    '/historial/atenciones/{id}/rectificaciones': {
        post: describir('Historial clinico', medico, {
            resumen: 'Rectificar atencion',

            descripcion:
                'Solo el medico autor puede rectificar la atencion. Debe indicar un motivo y al menos un campo con un cambio real.',

            parametros: idAtencion,
            esquema: historial.esquemaCrearRectificacion,

            datos: objeto({
                atencion: referencia('Atencion'),
                rectificacion: referencia('Rectificacion')
            }),

            estado: 201,
            errores: [404]
        })
    }
};
