import { z } from 'zod';

import { cedulaValida } from '../utils/cedula.js';

const id = z.number().int().positive().max(2147483647);

const esquemaComprador = z
    .strictObject({
        nombre: z.string().trim().min(2).max(200),

        identificacion: z.string().trim().min(3).max(20),

        tipoIdentificacion: z.enum(['CEDULA', 'RUC', 'PASAPORTE']),

        direccion: z.string().trim().max(300).nullable().default(null),

        correo: z.string().trim().max(254).email().nullable().default(null)
    })
    .refine(
        datos => {
            if (datos.tipoIdentificacion === 'CEDULA') {
                return cedulaValida(datos.identificacion);
            }

            if (datos.tipoIdentificacion === 'RUC') {
                return /^\d{13}$/.test(datos.identificacion);
            }

            return /^[a-zA-Z0-9]{3,20}$/.test(datos.identificacion);
        },
        {
            path: ['identificacion'],
            message: 'Identificacion del comprador incorrecta'
        }
    );

const esquemaDetalleFactura = z.strictObject({
    descripcion: z.string().trim().min(1).max(300),

    cantidad: z.number().int().min(1).max(2147483647),

    precioUnitario: z.number().min(0.01).max(9999999999.99).multipleOf(0.01),

    descuento: z.number().min(0).max(999999999999.99).multipleOf(0.01).default(0),

    impuestoIds: z
        .array(id)
        .min(1)
        .max(10)
        .refine(ids => new Set(ids).size === ids.length, {
            message: 'No se permiten impuestos duplicados'
        })
});

export const esquemaCrearFactura = z.strictObject({
    pacienteId: id,

    atencionId: id.nullable().default(null),

    comprador: esquemaComprador.optional(),

    detalles: z.array(esquemaDetalleFactura).min(1).max(100)
});

export const esquemaIdFactura = z.strictObject({
    id: z.coerce.number().int().positive().max(2147483647)
});

const fechaConsulta = z.iso.date().refine(fecha => !fecha.startsWith('0000-'), {
    message: 'Ingrese una fecha de calendario valida'
});

export const esquemaConsultaFacturas = z
    .strictObject({
        buscar: z.string().trim().max(100).default(''),

        estado: z.enum(['todos', 'Pendiente', 'Pagada', 'Anulada']).default('todos'),

        pagina: z.coerce.number().int().min(1).max(100000).default(1),

        limite: z.coerce.number().int().min(1).max(100).default(10),

        pacienteId: z.coerce.number().int().positive().max(2147483647).optional(),
        fechaDesde: fechaConsulta.optional(),
        fechaHasta: fechaConsulta.optional()
    })
    .refine(
        datos => !datos.fechaDesde || !datos.fechaHasta || datos.fechaDesde <= datos.fechaHasta,
        {
            path: ['fechaHasta'],
            message: 'La fecha final no puede ser anterior a la inicial'
        }
    );

export const esquemaRegistrarPago = z
    .strictObject({
        formaPago: z.enum(['efectivo', 'transferencia', 'tarjeta']),
        referencia: z.string().trim().max(80).nullable().default(null),
        formaPagoSri: z.enum(['01', '16', '19', '20']).optional()
    })
    .refine(datos => datos.formaPago === 'efectivo' || Boolean(datos.referencia), {
        path: ['referencia'],
        message: 'La referencia de pago es obligatoria'
    });

export const esquemaAnularFactura = z.strictObject({
    motivo: z.string().trim().min(10).max(300)
});
