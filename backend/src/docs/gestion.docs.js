import { ROLES } from '../constants/roles.js';

import * as usuarios from '../validators/user.validator.js';
import * as pacientes from '../validators/patient.validator.js';
import * as medicos from '../validators/doctor.validator.js';
import * as especialidades from '../validators/specialty.validator.js';

import { operacion, referencia, parametrosDesde, objeto, lista, paginado } from './operaciones.js';

const id = { type: 'integer', minimum: 1 };
const texto = { type: 'string' };
const fechaHora = { type: 'string', format: 'date-time' };

const fechas = {
    creadoEn: fechaHora,
    actualizadoEn: fechaHora
};

const persona = {
    id,
    cedula: texto,
    nombres: texto,
    apellidos: texto,
    telefono: texto,
    correo: { type: 'string', format: 'email' },
    estado: { type: 'boolean' },
    ...fechas
};

export const esquemasGestion = {
    Paginacion: objeto({
        pagina: id,
        limite: id,
        total: { type: 'integer', minimum: 0 },
        totalPaginas: { type: 'integer', minimum: 0 }
    }),

    Usuario: {
        allOf: [referencia('Perfil'), objeto(fechas)]
    },

    Rol: objeto({
        id,
        nombre: {
            type: 'string',
            enum: Object.values(ROLES)
        }
    }),

    Paciente: objeto({
        ...persona,

        fechaNacimiento: {
            type: 'string',
            format: 'date'
        },

        direccion: texto
    }),

    Medico: objeto({
        ...persona,

        usuarioId: {
            type: ['integer', 'null']
        },

        especialidades: lista(texto),
        especialidadIds: lista(id)
    }),

    Especialidad: objeto({
        id,
        nombre: texto,
        estado: { type: 'boolean' }
    })
};

const administracion = ROLES.ADMINISTRADOR;

const gestion = [ROLES.ADMINISTRADOR, ROLES.RECEPCION].join(', ');

const consultaClinica = [gestion, ROLES.MEDICO].join(', ');

const parametroId = parametrosDesde(usuarios.esquemaIdUsuario, 'path');

const catalogo = ({
    ruta,
    etiqueta,
    entidad,
    consulta,
    crear,
    actualizar,
    estado,
    rolesConsulta,
    rolesGestion,
    reglaConsulta = '',
    reglaRegistro = '',
    reglaEstado = ''
}) => {
    const datos = referencia(entidad);

    const descripcion = roles => `Roles autorizados: ${roles}.`;

    return {
        [ruta]: {
            get: operacion({
                etiqueta,
                resumen: `Listar ${etiqueta.toLowerCase()}`,

                descripcion: `${descripcion(rolesConsulta)} ${reglaConsulta}`.trim(),

                parametros: consulta ? parametrosDesde(consulta) : [],

                datos: consulta ? paginado(ruta.slice(1), datos) : lista(datos),

                errores: consulta ? [403, 422] : [403]
            }),

            post: operacion({
                etiqueta,
                resumen: `Registrar ${entidad.toLowerCase()}`,

                descripcion: `${descripcion(rolesGestion)} ${reglaRegistro}`.trim(),

                esquema: crear,
                datos,
                estado: 201,
                errores: [403, 409]
            })
        },

        [`${ruta}/{id}`]: {
            get: operacion({
                etiqueta,
                resumen: `Consultar ${entidad.toLowerCase()} por ID`,

                descripcion: `${descripcion(rolesConsulta)} ${reglaConsulta}`.trim(),

                parametros: parametroId,
                datos,
                errores: [403, 404, 422]
            }),

            put: operacion({
                etiqueta,
                resumen: `Actualizar ${entidad.toLowerCase()}`,

                descripcion: `${descripcion(rolesGestion)} ${reglaRegistro}`.trim(),

                parametros: parametroId,
                esquema: actualizar,
                datos,
                errores: [403, 404, 409]
            })
        },

        [`${ruta}/{id}/estado`]: {
            patch: operacion({
                etiqueta,

                resumen: `Activar o desactivar ${entidad.toLowerCase()}`,

                descripcion: `${descripcion(rolesGestion)} ${reglaEstado}`.trim(),

                parametros: parametroId,
                esquema: estado,
                datos,
                errores: [403, 404, 409]
            })
        }
    };
};

export const rutasGestion = {
    ...catalogo({
        ruta: '/usuarios',
        etiqueta: 'Usuarios',
        entidad: 'Usuario',

        consulta: usuarios.esquemaConsultaUsuarios,
        crear: usuarios.esquemaCrearUsuario,
        actualizar: usuarios.esquemaActualizarUsuario,
        estado: usuarios.esquemaEstadoUsuario,

        rolesConsulta: administracion,
        rolesGestion: administracion,

        reglaRegistro: 'Al crear: contrasena de al menos 15 caracteres y hasta 72 bytes.',

        reglaEstado: 'No se permite desactivar al ultimo administrador activo ni la cuenta propia.'
    }),

    '/usuarios/roles': {
        get: operacion({
            etiqueta: 'Usuarios',
            resumen: 'Consultar roles del sistema',
            descripcion: 'Rol autorizado: Administrador.',
            datos: lista(referencia('Rol')),
            errores: [403]
        })
    },

    '/usuarios/{id}/contrasena': {
        patch: operacion({
            etiqueta: 'Usuarios',
            resumen: 'Restablecer contrasena',

            descripcion:
                'Solo Administrador. No admite el cambio de la propia contrasena. La nueva contrasena debe tener al menos 15 caracteres y hasta 72 bytes.',

            parametros: parametroId,
            esquema: usuarios.esquemaRestablecerContrasena,
            errores: [403, 404, 409]
        })
    },

    ...catalogo({
        ruta: '/pacientes',
        etiqueta: 'Pacientes',
        entidad: 'Paciente',

        consulta: pacientes.esquemaConsultaPacientes,
        crear: pacientes.esquemaCrearPaciente,
        actualizar: pacientes.esquemaActualizarPaciente,
        estado: pacientes.esquemaEstadoPaciente,

        rolesConsulta: consultaClinica,
        rolesGestion: gestion,

        reglaConsulta: 'El medico solo consulta pacientes vinculados a sus citas.',

        reglaRegistro: 'Cedula ecuatoriana valida y fecha de nacimiento entre 1900 y hoy.',

        reglaEstado: 'No se permite desactivar pacientes con citas pendientes.'
    }),

    ...catalogo({
        ruta: '/medicos',
        etiqueta: 'Medicos',
        entidad: 'Medico',

        consulta: medicos.esquemaConsultaMedicos,
        crear: medicos.esquemaCrearMedico,
        actualizar: medicos.esquemaActualizarMedico,
        estado: medicos.esquemaEstadoMedico,

        rolesConsulta: gestion,
        rolesGestion: gestion,

        reglaRegistro:
            'Cedula ecuatoriana valida. Seleccionar especialidades activas y sin duplicados. No retirar especialidades con citas pendientes.',

        reglaEstado:
            'No desactivar medicos con citas pendientes. Para activar se requiere una especialidad activa.'
    }),

    '/medicos/{id}/usuario': {
        patch: operacion({
            etiqueta: 'Medicos',
            resumen: 'Vincular o desvincular una cuenta',

            descripcion:
                'Solo Administrador. El usuario debe estar activo y tener rol Medico. Enviar usuarioId null para desvincular.',

            parametros: parametroId,
            esquema: medicos.esquemaVincularUsuario,
            datos: referencia('Medico'),
            errores: [403, 404, 409]
        })
    },

    ...catalogo({
        ruta: '/especialidades',
        etiqueta: 'Especialidades',
        entidad: 'Especialidad',

        crear: especialidades.esquemaEspecialidad,
        actualizar: especialidades.esquemaEspecialidad,
        estado: especialidades.esquemaEstadoEspecialidad,

        rolesConsulta: gestion,
        rolesGestion: administracion,

        reglaEstado: 'No desactivar especialidades con medicos activos o citas pendientes.'
    })
};
