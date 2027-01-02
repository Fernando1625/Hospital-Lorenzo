import { z } from 'zod';

const id = z.number().int().positive().max(2147483647);

const textoClinico = z.string().trim().min(1).max(2000);

const camposClinicos = {
    sintomas: textoClinico,
    diagnostico: textoClinico,
    tratamiento: textoClinico,

    observaciones: z.string().trim().max(2000).nullable(),

    temperatura: z.number().min(25).max(45).multipleOf(0.01).nullable(),

    presionArterial: z
        .string()
        .trim()
        .regex(/^\d{2,3}\/\d{2,3}$/)
        .nullable(),

    frecuenciaCardiaca: z.number().int().min(20).max(250).nullable(),

    peso: z.number().min(0.01).max(500).multipleOf(0.01).nullable(),

    estatura: z.number().min(0.001).max(3).multipleOf(0.001).nullable()
};

export const esquemaCrearAtencion = z.strictObject({
    citaId: id,

    sintomas: camposClinicos.sintomas,
    diagnostico: camposClinicos.diagnostico,
    tratamiento: camposClinicos.tratamiento,

    observaciones: camposClinicos.observaciones.default(null),
    temperatura: camposClinicos.temperatura.default(null),
    presionArterial: camposClinicos.presionArterial.default(null),
    frecuenciaCardiaca: camposClinicos.frecuenciaCardiaca.default(null),
    peso: camposClinicos.peso.default(null),
    estatura: camposClinicos.estatura.default(null)
});

export const esquemaIdAtencion = z.strictObject({
    id: z.coerce.number().int().positive().max(2147483647)
});

export const esquemaIdHistorialPaciente = z.strictObject({
    pacienteId: z.coerce.number().int().positive().max(2147483647)
});

export const esquemaConsultaHistorial = z.strictObject({
    pagina: z.coerce.number().int().min(1).max(100000).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(10)
});

export const esquemaCrearRectificacion = z.strictObject({
    motivo: z.string().trim().min(1).max(2000),

    datosRectificados: z
        .strictObject(camposClinicos)
        .partial()
        .refine(datos => Object.keys(datos).length > 0, {
            message: 'Debe indicar al menos un campo para rectificar'
        })
});

export const esquemaActualizarAntecedentes = z.strictObject({
    versionActual: id.nullable(),
    antecedentes: textoClinico.nullable(),
    alergias: textoClinico.nullable(),
    motivo: z.string().trim().min(5).max(500)
});
