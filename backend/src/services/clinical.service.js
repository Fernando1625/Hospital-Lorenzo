import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';
import { ejecutarTransaccion } from '../database/transaction.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import { bloquearAdministracion } from '../repositories/user.repository.js';

import * as repositorio from '../repositories/clinical.repository.js';
import { verificarCambioAntecedentes } from '../utils/clinical-antecedents.js';

const rolesConsulta = [ROLES.ADMINISTRADOR, ROLES.MEDICO];

const camposRectificables = [
    'sintomas',
    'diagnostico',
    'tratamiento',
    'observaciones',
    'temperatura',
    'presionArterial',
    'frecuenciaCardiaca',
    'peso',
    'estatura'
];

const accesoDenegado = () =>
    new AppError('No tiene permisos para realizar esta operacion', 403, 'ACCESO_DENEGADO');

const atencionNoEncontrada = () =>
    new AppError('Atencion no encontrada', 404, 'ATENCION_NO_ENCONTRADA');

const pacienteNoEncontrado = () =>
    new AppError('Paciente no encontrado', 404, 'PACIENTE_NO_ENCONTRADO');

const citaNoEncontrada = () => new AppError('Cita no encontrada', 404, 'CITA_NO_ENCONTRADA');

const verificarPermisos = async (usuarioId, sesionId, roles, cliente) => {
    const usuario = await bloquearUsuario(usuarioId, cliente);

    if (!usuario || !usuario.estado || !roles.includes(usuario.rol)) {
        throw accesoDenegado();
    }

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (!sesion) {
        throw accesoDenegado();
    }

    return usuario;
};

const aplicarRectificaciones = (original, rectificaciones) => {
    const atencion = { ...original };

    for (const rectificacion of rectificaciones) {
        for (const campo of camposRectificables) {
            if (Object.hasOwn(rectificacion.datosRectificados, campo)) {
                atencion[campo] = rectificacion.datosRectificados[campo];
            }
        }
    }

    return atencion;
};

export const obtenerHistorialPaciente = async (pacienteId, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        const usuario = await verificarPermisos(usuarioId, sesionId, rolesConsulta, cliente);

        const filtroMedico = usuario.rol === ROLES.MEDICO ? usuarioId : null;

        const paciente = await repositorio.buscarPacienteHistorial(
            pacienteId,
            filtroMedico,
            cliente
        );

        if (!paciente) {
            throw pacienteNoEncontrado();
        }

        const desplazamiento = (datos.pagina - 1) * datos.limite;

        const atenciones = await repositorio.listarAtencionesPaciente(
            pacienteId,
            filtroMedico,
            datos.limite,
            desplazamiento,
            cliente
        );

        const total = await repositorio.contarAtencionesPaciente(pacienteId, filtroMedico, cliente);

        const rectificaciones = atenciones.length
            ? await repositorio.listarRectificaciones(
                  atenciones.map(atencion => atencion.id),
                  filtroMedico,
                  cliente
              )
            : [];

        const grupos = new Map();

        for (const rectificacion of rectificaciones) {
            const registros = grupos.get(rectificacion.atencionId) ?? [];

            registros.push(rectificacion);

            grupos.set(rectificacion.atencionId, registros);
        }

        const registros = atenciones.map(atencion => {
            const cambios = grupos.get(atencion.id) ?? [];

            return {
                ...aplicarRectificaciones(atencion, cambios),
                cantidadRectificaciones: cambios.length
            };
        });

        await repositorio.registrarAuditoriaClinica(
            usuarioId,
            'CONSULTAR_HISTORIAL',
            'PACIENTES',
            pacienteId,
            cliente
        );

        return {
            paciente,
            atenciones: registros,

            paginacion: {
                pagina: datos.pagina,
                limite: datos.limite,
                total,
                totalPaginas: Math.ceil(total / datos.limite)
            }
        };
    });
};

export const obtenerAtencion = async (id, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        const usuario = await verificarPermisos(usuarioId, sesionId, rolesConsulta, cliente);

        const filtroMedico = usuario.rol === ROLES.MEDICO ? usuarioId : null;

        const original = await repositorio.buscarAtencion(id, filtroMedico, cliente);

        if (!original) {
            throw atencionNoEncontrada();
        }

        const rectificaciones = await repositorio.listarRectificaciones(
            [id],
            filtroMedico,
            cliente
        );

        await repositorio.registrarAuditoriaClinica(
            usuarioId,
            'CONSULTAR_ATENCION',
            'ATENCIONES',
            id,
            cliente
        );

        return {
            atencion: aplicarRectificaciones(original, rectificaciones),
            original,
            rectificaciones
        };
    });
};

export const registrarAtencion = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);

        await verificarPermisos(usuarioId, sesionId, [ROLES.MEDICO], cliente);

        const cita = await repositorio.bloquearCitaClinica(datos.citaId, cliente);

        if (!cita || cita.medicoUsuarioId !== usuarioId) {
            throw citaNoEncontrada();
        }

        if (!cita.medicoActivo) {
            throw new AppError('El medico se encuentra inactivo', 409, 'MEDICO_INACTIVO');
        }

        if (!cita.pacienteActivo) {
            throw new AppError('El paciente se encuentra inactivo', 409, 'PACIENTE_INACTIVO');
        }

        const existente = await repositorio.buscarAtencionPorCita(cita.id, cliente);

        if (existente) {
            throw new AppError(
                'La cita ya tiene una atencion registrada',
                409,
                'ATENCION_DUPLICADA'
            );
        }

        if (cita.estado !== 'En atención') {
            throw new AppError('La cita debe encontrarse en atencion', 409, 'ESTADO_CITA_INVALIDO');
        }

        const atencion = await repositorio.crearAtencion(cita, datos, cliente);

        const citaFinalizada = await repositorio.finalizarCitaAtendida(cita.id, cliente);

        if (!citaFinalizada) {
            throw new AppError('No fue posible finalizar la cita', 409, 'ESTADO_CITA_INVALIDO');
        }

        await repositorio.registrarAuditoriaClinica(
            usuarioId,
            'REGISTRAR_ATENCION',
            'ATENCIONES',
            atencion.id,
            cliente
        );

        await repositorio.registrarAuditoriaClinica(
            usuarioId,
            'FINALIZAR_CITA',
            'CITAS',
            cita.id,
            cliente
        );

        return {
            atencion,
            cita: citaFinalizada
        };
    });
};

export const rectificarAtencion = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);

        await verificarPermisos(usuarioId, sesionId, [ROLES.MEDICO], cliente);

        const medico = await repositorio.buscarMedicoClinico(usuarioId, cliente);

        if (!medico) {
            throw accesoDenegado();
        }

        await repositorio.bloquearRectificaciones(id, cliente);

        const original = await repositorio.buscarAtencion(id, usuarioId, cliente);

        if (!original) {
            throw atencionNoEncontrada();
        }

        if (original.medicoId !== medico.id) {
            throw accesoDenegado();
        }

        const anteriores = await repositorio.listarRectificaciones([id], usuarioId, cliente);

        const actual = aplicarRectificaciones(original, anteriores);

        const cambios = Object.fromEntries(
            Object.entries(datos.datosRectificados).filter(
                ([campo, valor]) => camposRectificables.includes(campo) && actual[campo] !== valor
            )
        );

        if (Object.keys(cambios).length === 0) {
            throw new AppError(
                'La rectificacion no contiene cambios',
                422,
                'RECTIFICACION_SIN_CAMBIOS'
            );
        }

        const rectificacion = await repositorio.crearRectificacion(
            id,
            usuarioId,
            {
                motivo: datos.motivo,
                datosRectificados: cambios
            },
            cliente
        );

        await repositorio.registrarAuditoriaClinica(
            usuarioId,
            'RECTIFICAR_ATENCION',
            'RECTIFICACIONES_ATENCIONES',
            rectificacion.id,
            cliente
        );

        return {
            atencion: aplicarRectificaciones(original, [...anteriores, rectificacion]),
            rectificacion
        };
    });
};

export const obtenerAntecedentesPaciente = async (pacienteId, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        const usuario = await verificarPermisos(usuarioId, sesionId, rolesConsulta, cliente);
        const filtroMedico = usuario.rol === ROLES.MEDICO ? usuarioId : null;

        const paciente = await repositorio.buscarPacienteHistorial(pacienteId, filtroMedico, cliente);

        if (!paciente) {
            throw pacienteNoEncontrado();
        }

        const actual = await repositorio.buscarAntecedentesActuales(pacienteId, cliente);

        await repositorio.registrarAuditoriaClinica(
            usuarioId,
            'CONSULTAR_ANTECEDENTES',
            'PACIENTES',
            pacienteId,
            cliente
        );

        return { actual };
    });
};

export const actualizarAntecedentesPaciente = async (pacienteId, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);
        await verificarPermisos(usuarioId, sesionId, [ROLES.MEDICO], cliente);

        const paciente = await repositorio.buscarPacienteHistorial(pacienteId, usuarioId, cliente);

        if (!paciente) {
            throw pacienteNoEncontrado();
        }

        if (!paciente.estado) {
            throw new AppError('El paciente se encuentra inactivo', 409, 'PACIENTE_INACTIVO');
        }

        const medico = await repositorio.buscarMedicoClinico(usuarioId, cliente);

        if (!medico) {
            throw accesoDenegado();
        }

        const vigente = await repositorio.buscarAntecedentesActuales(pacienteId, cliente);

        verificarCambioAntecedentes(vigente, datos);

        const actual = await repositorio.crearVersionAntecedentes(
            pacienteId,
            medico.id,
            usuarioId,
            datos,
            cliente
        );

        await repositorio.registrarAuditoriaClinica(
            usuarioId,
            'ACTUALIZAR_ANTECEDENTES',
            'ANTECEDENTES_CLINICOS',
            actual.id,
            cliente
        );

        return { actual };
    });
};
