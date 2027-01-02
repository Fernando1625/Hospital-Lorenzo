import { ROLES } from '../constants/roles.js';

import * as facturas from '../validators/billing.validator.js';
import * as notas from '../validators/credit-note.validator.js';
import * as sri from '../validators/sri.validator.js';
import * as control from '../validators/sri-control.validator.js';
import * as auditoria from '../validators/audit.validator.js';

import { operacion, referencia, parametrosDesde, objeto, lista, paginado } from './operaciones.js';

const entero = { type: 'integer' };
const enteroNulo = { type: ['integer', 'null'] };
const texto = { type: 'string' };
const textoNulo = { type: ['string', 'null'] };
const booleano = { type: 'boolean' };
const fechaHora = { type: 'string', format: 'date-time' };

const fechaNula = {
    type: ['string', 'null'],
    format: 'date-time'
};

const decimal = {
    type: 'string',
    example: '10.00'
};

const identificadorLargo = {
    type: 'string',
    pattern: '^[0-9]+$'
};

const campos = (tipo, nombres) =>
    Object.fromEntries(nombres.split(' ').map(nombre => [nombre, tipo]));

const totales = campos(decimal, 'subtotal descuento impuestos total');

const autorizacion = {
    numeroAutorizacion: textoNulo,
    fechaAutorizacion: fechaNula
};

const estadoFinanciero = {
    type: 'string',
    enum: ['Pendiente', 'Pagada', 'Anulada']
};

const resumenDocumento = {
    id: entero,
    tipoComprobante: texto,
    facturaId: enteroNulo,
    notaCreditoId: enteroNulo,
    ambiente: entero,
    secuencial: entero,
    claveAcceso: texto,
    estadoTributario: texto,
    fechaEmision: fechaHora,
    ...autorizacion
};

const impuestoDetalle = {
    id: entero,
    impuestoId: entero,
    codigo: texto,
    codigoPorcentaje: texto,
    tarifa: decimal,
    baseImponible: decimal,
    valor: decimal
};

const detalle = {
    id: entero,
    descripcion: texto,
    cantidad: entero,
    precioUnitario: decimal,
    descuento: decimal,
    subtotal: decimal
};

const tarea = {
    id: identificadorLargo,
    tipo: texto,
    estado: texto,
    intentos: entero,
    maxIntentos: entero
};

const resumenPersonas = objeto(campos(entero, 'total activos inactivos'));

export const esquemasFinancieros = {
    Factura: objeto({
        id: entero,
        pacienteId: entero,
        atencionId: enteroNulo,

        ...campos(
            texto,
            'numero pacienteNombre pacienteCedula compradorNombre compradorIdentificacion compradorTipoIdentificacion descripcion'
        ),

        ...campos(textoNulo, 'compradorDireccion compradorCorreo motivoAnulacion'),

        ...campos(fechaHora, 'fechaEmision creadoEn actualizadoEn'),

        fechaAnulacion: fechaNula,

        ...totales,

        estado: estadoFinanciero,

        ...campos(enteroNulo, 'comprobanteId ambiente secuencial'),

        ...campos(textoNulo, 'estadoTributario claveAcceso'),

        ...autorizacion
    }),

    ImpuestoVigente: objeto({
        id: entero,
        nombre: texto,
        codigo: texto,
        codigoPorcentaje: texto,
        tarifa: decimal,
        vigenteDesde: texto,
        vigenteHasta: textoNulo
    }),

    Pago: objeto({
        id: entero,
        facturaId: entero,
        fechaPago: fechaHora,

        formaPago: {
            type: 'string',
            enum: ['efectivo', 'transferencia', 'tarjeta']
        },

        referencia: textoNulo,
        monto: decimal
    }),

    DetalleFactura: objeto({
        ...detalle,

        facturaId: entero,

        impuestos: lista(
            objeto({
                ...impuestoDetalle,
                detalleFacturaId: entero
            })
        )
    }),

    FacturaCompleta: {
        allOf: [
            referencia('Factura'),

            objeto({
                detalles: lista(referencia('DetalleFactura')),
                pagos: lista(referencia('Pago'))
            })
        ]
    },

    Comprobante: objeto({
        ...resumenDocumento,

        puntoEmisionId: entero,
        tipoEmision: entero,
        versionXml: texto,
        creadoEn: fechaHora,
        actualizadoEn: fechaHora
    }),

    NotaCredito: objeto({
        id: entero,
        facturaId: entero,
        motivo: texto,
        fechaEmision: fechaHora,

        ...totales,

        claveIdempotencia: {
            type: ['string', 'null'],
            format: 'uuid'
        },

        comprobanteId: enteroNulo,
        claveAcceso: textoNulo,
        estadoTributario: textoNulo,

        ...autorizacion,

        rideDisponible: booleano
    }),

    NotaCreditoCompleta: {
        allOf: [
            referencia('NotaCredito'),

            objeto({
                detalles: lista(
                    objeto({
                        ...detalle,

                        detalleFacturaId: entero,

                        impuestos: lista(
                            objeto({
                                ...impuestoDetalle,
                                detalleNotaCreditoId: entero
                            })
                        )
                    })
                )
            })
        ]
    },

    EstadoComprobante: objeto({
        comprobante: objeto({
            ...resumenDocumento,

            xmlDisponible: booleano,
            rideDisponible: booleano,
            estadoFinanciero: textoNulo
        }),

        tareas: lista(
            objeto({
                ...tarea,

                disponibleDesde: fechaHora,
                ultimoError: textoNulo,
                completadoEn: fechaNula
            })
        ),

        eventos: lista(
            objeto({
                id: identificadorLargo,
                tipoEvento: texto,
                codigoRespuesta: textoNulo,
                fechaEvento: fechaHora
            })
        ),

        correo: {
            anyOf: [
                objeto({
                    id: identificadorLargo,
                    estado: texto,
                    intentos: entero,
                    proximoIntento: fechaNula,
                    fechaEnvio: fechaNula,
                    ultimoError: textoNulo
                }),

                { type: 'null' }
            ]
        }
    }),

    Dashboard: {
        type: 'object',

        required: ['rol', 'zonaHoraria', 'generadoEn', 'fechaActual'],

        properties: {
            rol: {
                type: 'string',
                enum: Object.values(ROLES)
            },

            zonaHoraria: {
                type: 'string',
                const: 'America/Guayaquil'
            },

            generadoEn: fechaHora,

            fechaActual: {
                type: 'string',
                format: 'date'
            },

            pacientes: resumenPersonas,
            medicos: resumenPersonas,

            citas: objeto(
                campos(
                    entero,
                    'total programadas confirmadas enAtencion atendidas canceladas noAsistio hoy'
                )
            ),

            atenciones: objeto(campos(entero, 'total hoy')),

            facturacion: objeto({
                ...campos(
                    entero,
                    'total pagadas pendientes anuladas pendientesConciliacion totalPagos'
                ),

                ...campos(
                    decimal,
                    'montoPendienteBruto montoPendienteSinNotasCredito montoPendienteConciliacion montoPagado montoPagadoHoy montoPagadoMes'
                )
            }),

            comprobantes: lista(
                objeto({
                    ambiente: entero,
                    tipoComprobante: texto,
                    estadoTributario: texto,
                    total: entero,
                    montoNotasCreditoAutorizadas: textoNulo
                })
            )
        }
    },

    Auditoria: objeto({
        eventos: lista(
            objeto({
                id: identificadorLargo,
                usuarioId: enteroNulo,
                accion: texto,
                entidad: texto,
                entidadId: enteroNulo,

                resultado: {
                    type: 'string',
                    enum: ['EXITOSO', 'FALLIDO']
                },

                fechaEvento: fechaHora
            })
        ),

        paginacion: objeto({
            limite: entero,
            hayMas: booleano,
            siguienteCursor: textoNulo
        })
    })
};

const administracion = [ROLES.ADMINISTRADOR];

const financiero = [ROLES.ADMINISTRADOR, ROLES.FACTURACION];

const idFactura = parametrosDesde(facturas.esquemaIdFactura, 'path');

const idNota = parametrosDesde(notas.esquemaIdNotaCredito, 'path');

const idComprobante = parametrosDesde(control.esquemaIdComprobante, 'path');

const documentar = (etiqueta, opciones, roles = financiero) =>
    operacion({
        ...opciones,

        etiqueta,

        descripcion: `Roles autorizados: ${roles.join(', ')}. ${opciones.descripcion ?? ''}`.trim(),

        errores: [403, ...(opciones.errores ?? [])]
    });

const emitir = (etiqueta, opciones) => {
    const resultado = documentar(etiqueta, {
        ...opciones,
        estado: 202
    });

    resultado.responses[202].description = 'Solicitud programada para procesamiento';

    resultado.responses[200] = {
        ...resultado.responses[202],
        description: 'Solicitud ya registrada'
    };

    return resultado;
};

const descargar = (etiqueta, resumen, parametros, tipo, errores) => {
    const resultado = documentar(etiqueta, {
        resumen,

        descripcion: 'Descarga del documento autorizado cuando este disponible.',

        parametros,
        errores
    });

    resultado.responses[200] = {
        description: 'Documento descargado',

        headers: {
            'Content-Disposition': {
                schema: { type: 'string' },
                description: 'Nombre del archivo adjunto'
            }
        },

        content: {
            [tipo]: {
                schema: {
                    type: 'string',
                    format: 'binary'
                }
            }
        }
    };

    return resultado;
};

export const rutasFinancieras = {
    '/facturas': {
        get: documentar('Facturacion', {
            resumen: 'Listar facturas',
            descripcion:
                'Filtra por fecha de emision mediante fechaDesde y fechaHasta (AAAA-MM-DD). Ambos limites son opcionales e inclusivos segun America/Guayaquil. La paginacion cuenta solo las coincidencias.',

            parametros: parametrosDesde(facturas.esquemaConsultaFacturas),

            datos: paginado('facturas', referencia('Factura')),

            errores: [422]
        }),

        post: documentar('Facturacion', {
            resumen: 'Registrar factura interna',

            descripcion:
                'Admite una tarifa de IVA vigente por detalle. El servidor calcula los importes y valida la relacion entre paciente y atencion.',

            esquema: facturas.esquemaCrearFactura,
            datos: referencia('FacturaCompleta'),
            estado: 201,
            errores: [404, 409]
        })
    },

    '/facturas/impuestos': {
        get: documentar('Facturacion', {
            resumen: 'Consultar impuestos vigentes',
            datos: lista(referencia('ImpuestoVigente'))
        })
    },

    '/facturas/{id}': {
        get: documentar('Facturacion', {
            resumen: 'Consultar factura por ID',
            parametros: idFactura,
            datos: referencia('FacturaCompleta'),
            errores: [404, 422]
        })
    },

    '/facturas/{id}/pagos': {
        post: documentar('Facturacion', {
            resumen: 'Registrar pago completo',

            descripcion:
                'No admite pagos duplicados. Transferencia y tarjeta requieren una referencia; no enviar numeros de tarjeta. Debe ser compatible con la forma de pago declarada al SRI.',

            parametros: idFactura,
            esquema: facturas.esquemaRegistrarPago,

            datos: objeto({
                factura: objeto({
                    id: entero,

                    estado: {
                        type: 'string',
                        const: 'Pagada'
                    }
                }),

                pago: referencia('Pago')
            }),

            estado: 201,
            errores: [404, 409]
        })
    },

    '/facturas/{id}/anular': {
        patch: documentar(
            'Facturacion',

            {
                resumen: 'Anular factura interna',

                descripcion: 'Solo facturas pendientes, sin pago ni comprobante electronico.',

                parametros: idFactura,
                esquema: facturas.esquemaAnularFactura,

                datos: objeto({
                    id: entero,

                    estado: {
                        type: 'string',
                        const: 'Anulada'
                    },

                    motivoAnulacion: texto,
                    fechaAnulacion: fechaHora
                }),

                errores: [404, 409]
            },

            administracion
        )
    },

    '/facturas/{id}/comprobante/emitir': {
        post: emitir('SRI', {
            resumen: 'Emitir comprobante electronico',

            descripcion:
                'Genera un comprobante y programa su procesamiento. No equivale a autorizacion del SRI. Si ya existe, devuelve el comprobante registrado.',

            parametros: idFactura,
            esquema: sri.esquemaEmitirFactura,
            datos: referencia('Comprobante'),
            errores: [404, 409]
        })
    },

    '/facturas/{id}/comprobante': {
        get: documentar('SRI', {
            resumen: 'Consultar comprobante de factura',
            parametros: idFactura,
            datos: referencia('Comprobante'),
            errores: [404, 422]
        })
    },

    '/facturas/{id}/comprobante/xml': {
        get: descargar(
            'SRI',
            'Descargar XML de factura',
            idFactura,
            'application/xml',
            [404, 409, 422]
        )
    },

    '/facturas/{id}/comprobante/ride': {
        get: descargar(
            'SRI',
            'Descargar RIDE de factura',
            idFactura,
            'application/pdf',
            [404, 409, 422]
        )
    },

    '/facturas/{id}/notas-credito': {
        get: documentar('Notas de credito', {
            resumen: 'Listar notas de credito de una factura',
            parametros: idFactura,
            datos: lista(referencia('NotaCredito')),
            errores: [404, 422]
        }),

        post: emitir('Notas de credito', {
            resumen: 'Emitir nota de credito',

            descripcion:
                'Requiere comprobante original autorizado, cantidades que no excedan lo disponible y una clave de idempotencia UUID.',

            parametros: idFactura,
            esquema: notas.esquemaCrearNotaCredito,
            datos: referencia('NotaCredito'),
            errores: [404, 409]
        })
    },

    '/notas-credito/{id}': {
        get: documentar('Notas de credito', {
            resumen: 'Consultar nota de credito',
            parametros: idNota,
            datos: referencia('NotaCreditoCompleta'),
            errores: [404, 422]
        })
    },

    '/notas-credito/{id}/xml': {
        get: descargar(
            'Notas de credito',
            'Descargar XML de nota de credito',
            idNota,
            'application/xml',
            [404, 409, 422]
        )
    },

    '/notas-credito/{id}/ride': {
        get: descargar(
            'Notas de credito',
            'Descargar RIDE de nota de credito',
            idNota,
            'application/pdf',
            [404, 409, 422]
        )
    },

    '/comprobantes/{id}/estado': {
        get: documentar('SRI', {
            resumen: 'Consultar estado del comprobante',

            descripcion:
                'Incluye estado financiero, tributario, tareas, eventos y estado de envio de correo.',

            parametros: idComprobante,
            datos: referencia('EstadoComprobante'),
            errores: [404, 422]
        })
    },

    '/comprobantes/{id}/reintentar': {
        post: documentar(
            'SRI',

            {
                resumen: 'Reintentar procesamiento',

                descripcion:
                    'Solo tareas fallidas y del ambiente de pruebas habilitado. El reintento se programa de forma asincrona.',

                parametros: idComprobante,
                esquema: control.esquemaReintentarComprobante,

                datos: objeto({
                    comprobanteId: entero,
                    tarea: objeto(tarea)
                }),

                estado: 202,
                errores: [404, 409]
            },

            administracion
        )
    },

    '/dashboard/resumen': {
        get: documentar(
            'Dashboard',

            {
                resumen: 'Consultar resumen por rol',

                descripcion:
                    'Los indicadores disponibles dependen del rol; el medico recibe los indicadores correspondientes a su cuenta.',

                datos: referencia('Dashboard')
            },

            Object.values(ROLES)
        )
    },

    '/auditoria': {
        get: documentar(
            'Auditoria',

            {
                resumen: 'Consultar eventos de auditoria',

                descripcion:
                    'Paginacion mediante cursor. Las fechas se interpretan en America/Guayaquil.',

                parametros: parametrosDesde(auditoria.esquemaConsultaAuditoria),

                datos: referencia('Auditoria'),
                errores: [422, 429]
            },

            administracion
        )
    }
};
