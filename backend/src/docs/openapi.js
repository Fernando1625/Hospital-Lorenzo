import { ROLES } from '../constants/roles.js';
import { esquemasGestion, rutasGestion } from './gestion.docs.js';

import {
    esquemaLogin,
    esquemaRefresh,
    esquemaCambioContrasena
} from '../validators/auth.validator.js';

import { operacion, referencia } from './operaciones.js';

import { esquemasAsistenciales, rutasAsistenciales } from './asistencial.docs.js';

import { esquemasFinancieros, rutasFinancieras } from './financiero.docs.js';

import { rutasContextoFacturacion } from './billing-context.docs.js';

const estadoServicio = {
    type: 'object',

    properties: {
        estado: { type: 'string' },
        fecha: { type: 'string', format: 'date-time' }
    },

    required: ['estado', 'fecha']
};

const perfil = {
    type: 'object',

    properties: {
        id: { type: 'integer' },
        nombres: { type: 'string' },
        apellidos: { type: 'string' },
        nombreUsuario: { type: 'string' },
        correo: { type: 'string', format: 'email' },
        rol: { type: 'string', enum: Object.values(ROLES) },
        estado: { type: 'boolean' }
    },

    required: ['id', 'nombres', 'apellidos', 'nombreUsuario', 'correo', 'rol', 'estado']
};

const sesion = {
    type: 'object',

    properties: {
        usuario: referencia('Perfil'),

        accessToken: { type: 'string' },

        refreshToken: {
            type: 'string',
            pattern: '^[a-f0-9]{128}$'
        },

        tipoToken: {
            type: 'string',
            const: 'Bearer'
        },

        expiraSesion: {
            type: 'string',
            format: 'date-time'
        }
    },

    required: ['usuario', 'accessToken', 'refreshToken', 'tipoToken', 'expiraSesion']
};

export const openapi = {
    openapi: '3.1.0',

    info: {
        title: 'Hospital-Lorenzo API REST',
        version: '1.0.0',
        description: 'API del sistema de gestion hospitalaria.'
    },

    servers: [
        {
            url: '/api/v1'
        }
    ],

    security: [
        {
            bearerAuth: []
        }
    ],

    tags: [
        { name: 'Estado' },
        { name: 'Autenticacion' },
        { name: 'Usuarios' },
        { name: 'Pacientes' },
        { name: 'Medicos' },
        { name: 'Especialidades' },
        { name: 'Horarios' },
        { name: 'Citas' },
        { name: 'Historial clinico' },
        { name: 'Facturacion' },
        { name: 'SRI' },
        { name: 'Notas de credito' },
        { name: 'Dashboard' },
        { name: 'Auditoria' }
    ],

    components: {
        securitySchemes: {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT'
            }
        },

        schemas: {
            Error: {
                type: 'object',

                properties: {
                    exito: {
                        type: 'boolean',
                        const: false
                    },

                    mensaje: { type: 'string' },

                    codigo: { type: 'string' }
                },

                required: ['exito', 'mensaje', 'codigo']
            },

            Perfil: perfil,
            Sesion: sesion,
            EstadoServicio: estadoServicio,
            ...esquemasGestion,
            ...esquemasAsistenciales,
            ...esquemasFinancieros
        }
    },

    paths: {
        ...rutasGestion,
        ...rutasAsistenciales,
        ...rutasFinancieras,
        ...rutasContextoFacturacion,
        '/health': {
            get: operacion({
                etiqueta: 'Estado',
                resumen: 'Verificar el estado de la API',
                publico: true,
                datos: referencia('EstadoServicio')
            })
        },

        '/health/ready': {
            get: operacion({
                etiqueta: 'Estado',
                resumen: 'Verificar disponibilidad de PostgreSQL',
                publico: true,
                datos: referencia('EstadoServicio'),
                errores: [429]
            })
        },

        '/auth/login': {
            post: operacion({
                etiqueta: 'Autenticacion',
                resumen: 'Iniciar sesion',
                descripcion: 'Utiliza el nombre de usuario o correo y la contrasena.',
                publico: true,
                esquema: esquemaLogin,
                datos: referencia('Sesion'),
                errores: [401, 429]
            })
        },

        '/auth/refresh': {
            post: operacion({
                etiqueta: 'Autenticacion',
                resumen: 'Renovar sesion',
                descripcion: 'El refresh token anterior queda sustituido por uno nuevo.',
                publico: true,
                esquema: esquemaRefresh,
                datos: referencia('Sesion'),
                errores: [401, 429]
            })
        },

        '/auth/me': {
            get: operacion({
                etiqueta: 'Autenticacion',
                resumen: 'Obtener perfil autenticado',
                datos: referencia('Perfil')
            })
        },

        '/auth/logout': {
            post: operacion({
                etiqueta: 'Autenticacion',
                resumen: 'Cerrar sesion'
            })
        },

        '/auth/change-password': {
            post: operacion({
                etiqueta: 'Autenticacion',
                resumen: 'Cambiar contrasena',
                descripcion:
                    'La nueva contrasena debe ser distinta, tener al menos 15 caracteres y no superar 72 bytes.',
                esquema: esquemaCambioContrasena,
                errores: [429]
            })
        }
    }
};
