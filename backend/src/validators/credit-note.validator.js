import { z } from 'zod';

const esquemaId = z.coerce.number().int().positive().max(2147483647);

export const esquemaIdNotaCredito = z.strictObject({
    id: esquemaId
});

export const esquemaCrearNotaCredito = z
    .strictObject({
        claveIdempotencia: z.uuid(),

        motivo: z.string().trim().min(10).max(300),

        detalles: z
            .array(
                z.strictObject({
                    detalleId: z.number().int().positive().max(2147483647),

                    cantidad: z.number().int().positive().max(2147483647)
                })
            )
            .min(1)
            .max(100)
    })
    .refine(
        datos =>
            new Set(datos.detalles.map(detalle => detalle.detalleId)).size ===
            datos.detalles.length,
        {
            path: ['detalles'],
            message: 'No se permiten detalles duplicados'
        }
    );
