import { z } from 'zod';

import { ESTADOS_CITA } from '../constants/appointment.states.js';

import { duracionCitaValida } from '../utils/appointment.js';

const id = z.number().int().positive().max(2147483647);

const idParametro = z.coerce.number().int().positive().max(2147483647);

const fecha = z.iso.date().refine(valor => valor >= '1900-01-01', {
    message: 'Fecha invalida'
});

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'La hora debe tener el formato HH:mm'
});

const camposCita = {
    pacienteId: id,
    medicoId: id,
    especialidadId: id,
    fecha,
    horaInicio: hora,
    horaFin: hora,
    motivo: z.string().trim().min(1).max(300)
};

export const esquemaCrearCita = z
    .strictObject(camposCita)
    .refine(datos => duracionCitaValida(datos.horaInicio, datos.horaFin), {
        message: 'La cita debe tener una duracion de treinta minutos',
        path: ['horaFin']
    });

export const esquemaReprogramarCita = esquemaCrearCita;

export const esquemaIdCita = z.strictObject({
    id: idParametro
});

export const esquemaEstadoCita = z.strictObject({
    estado: z.enum([
        ESTADOS_CITA.CONFIRMADA,
        ESTADOS_CITA.EN_ATENCION,
        ESTADOS_CITA.CANCELADA,
        ESTADOS_CITA.NO_ASISTIO
    ])
});

export const esquemaConsultaCitas = z.strictObject({
    buscar: z.string().trim().max(100).default(''),

    estado: z.enum(['todos', ...Object.values(ESTADOS_CITA)]).default('todos'),

    fecha: fecha.optional(),

    medicoId: idParametro.optional(),

    pacienteId: idParametro.optional(),

    pagina: z.coerce.number().int().min(1).max(100000).default(1),

    limite: z.coerce.number().int().min(1).max(100).default(10)
});

export const esquemaDisponibilidadCita = z.strictObject({
    medicoId: idParametro,
    pacienteId: idParametro,
    fecha,
    citaId: idParametro.optional()
});
