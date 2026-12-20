import { z } from 'zod';

export const referencia = nombre => ({
    $ref: `#/components/schemas/${nombre}`
});

export const esquemaEntrada = esquema => {
    const resultado = z.toJSONSchema(esquema, {
        io: 'input'
    });

    delete resultado.$schema;

    return resultado;
};

const mensajes = {
    400: 'JSON incorrecto',
    401: 'Autenticacion requerida o credenciales invalidas',
    403: 'Acceso no autorizado',
    404: 'Recurso no encontrado',
    409: 'Conflicto con el estado actual',
    413: 'Solicitud demasiado grande',
    415: 'Codificacion no admitida',
    422: 'Datos invalidos',
    429: 'Demasiadas solicitudes',
    500: 'Error interno del servidor',
    503: 'Servicio temporalmente no disponible'
};

export const operacion = ({
    etiqueta,
    resumen,
    descripcion,
    publico = false,
    esquema,
    datos,
    estado = 200,
    errores = [],
    parametros = []
}) => {
    const codigos = new Set([
        500,
        503,
        ...(!publico ? [401] : []),
        ...(esquema ? [400, 413, 415, 422] : []),
        ...errores
    ]);

    const propiedades = {
        exito: { type: 'boolean', const: true },
        mensaje: { type: 'string' },
        ...(datos ? { datos } : {})
    };

    return {
        tags: [etiqueta],
        summary: resumen,

        ...(descripcion ? { description: descripcion } : {}),

        ...(publico ? { security: [] } : {}),

        ...(parametros.length ? { parameters: parametros } : {}),

        ...(esquema
            ? {
                  requestBody: {
                      required: true,
                      content: {
                          'application/json': {
                              schema: esquemaEntrada(esquema)
                          }
                      }
                  }
              }
            : {}),

        responses: {
            [estado]: {
                description: 'Operacion exitosa',
                content: {
                    'application/json': {
                        schema: {
                            type: 'object',
                            properties: propiedades,
                            required: Object.keys(propiedades)
                        }
                    }
                }
            },

            ...Object.fromEntries(
                [...codigos].map(codigo => [
                    codigo,
                    {
                        description: mensajes[codigo],
                        content: {
                            'application/json': {
                                schema: referencia('Error')
                            }
                        }
                    }
                ])
            )
        }
    };
};

export const parametrosDesde = (esquema, ubicacion = 'query') => {
    const { properties = {}, required = [] } = esquemaEntrada(esquema);

    return Object.entries(properties).map(([nombre, schema]) => ({
        name: nombre,
        in: ubicacion,
        required: ubicacion === 'path' || required.includes(nombre),
        schema
    }));
};

export const objeto = properties => ({
    type: 'object',
    properties,
    required: Object.keys(properties)
});

export const lista = items => ({
    type: 'array',
    items
});

export const paginado = (nombre, schema) =>
    objeto({
        [nombre]: lista(schema),
        paginacion: referencia('Paginacion')
    });
