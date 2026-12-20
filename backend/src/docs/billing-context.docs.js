import { operacion } from './operaciones.js';

const identificador = {
    type: 'integer',
    minimum: 1,
    maximum: 2147483647
};

const parametrosPaginacion = limite => [
    {
        name: 'pagina',
        in: 'query',
        schema: {
            type: 'integer',
            minimum: 1,
            maximum: 100000,
            default: 1
        }
    },
    {
        name: 'limite',
        in: 'query',
        schema: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: limite
        }
    }
];

const respuestaPaginada = (nombre, esquema) => ({
    type: 'object',

    properties: {
        [nombre]: {
            type: 'array',
            items: esquema
        },

        pagina: {
            type: 'integer'
        },

        hayMas: {
            type: 'boolean'
        }
    },

    required: [nombre, 'pagina', 'hayMas']
});

const pacienteFacturable = {
    type: 'object',

    properties: {
        id: identificador,
        cedula: { type: 'string' },
        nombres: { type: 'string' },
        apellidos: { type: 'string' }
    },

    required: ['id', 'cedula', 'nombres', 'apellidos']
};

const atencionFacturable = {
    type: 'object',

    properties: {
        id: identificador,

        pacienteId: identificador,

        citaId: {
            type: ['integer', 'null']
        },

        fechaAtencion: {
            type: 'string',
            format: 'date-time'
        }
    },

    required: ['id', 'pacienteId', 'citaId', 'fechaAtencion']
};

export const rutasContextoFacturacion = {
    '/facturas/contexto/pacientes': {
        get: operacion({
            etiqueta: 'Facturacion',

            resumen: 'Consultar pacientes activos para facturacion',

            descripcion:
                'Disponible para Administrador y Facturación. No expone informacion clinica.',

            parametros: [
                {
                    name: 'buscar',
                    in: 'query',
                    schema: {
                        type: 'string',
                        maxLength: 100
                    }
                },

                ...parametrosPaginacion(30)
            ],

            datos: respuestaPaginada('pacientes', pacienteFacturable),

            errores: [403, 422]
        })
    },

    '/facturas/contexto/pacientes/{pacienteId}/atenciones': {
        get: operacion({
            etiqueta: 'Facturacion',

            resumen: 'Consultar atenciones disponibles para facturacion',

            descripcion:
                'Devuelve atenciones elegibles para facturacion que todavia no tienen una factura asociada.',

            parametros: [
                {
                    name: 'pacienteId',
                    in: 'path',
                    required: true,
                    schema: identificador
                },

                ...parametrosPaginacion(100)
            ],

            datos: respuestaPaginada('atenciones', atencionFacturable),

            errores: [403, 404, 409, 422]
        })
    }
};
