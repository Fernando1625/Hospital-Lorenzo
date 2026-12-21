import { z } from 'zod';

const id = z.number().int().positive().max(2147483647);

const idParametro = z.coerce.number().int().positive().max(2147483647);

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'La hora debe tener el formato HH:mm'
});

const camposHorario = {
    diaSemana: z.number().int().min(1).max(7),
    horaInicio: hora,
    horaFin: hora
};

const intervaloValido = datos => datos.horaInicio < datos.horaFin;

const mensajeIntervalo = {
    message: 'La hora de inicio debe ser anterior a la hora final',
    path: ['horaFin']
};

export const esquemaCrearHorario = z
    .strictObject({
        medicoId: id,
        ...camposHorario
    })
    .refine(intervaloValido, mensajeIntervalo);

export const esquemaActualizarHorario = z
    .strictObject({
        ...camposHorario
    })
    .refine(intervaloValido, mensajeIntervalo);

export const esquemaIdHorario = z.strictObject({
    id: idParametro
});

export const esquemaConsultaHorarios = z.strictObject({
    medicoId: idParametro
});

export const esquemaDisponibilidadHorario = z.strictObject({
    medicoId: idParametro,
    fecha: z.iso.date()
});
