import { ROLES } from '../constants/roles.js';

import { AppError } from '../errors/app.error.js';

import { ejecutarTransaccion } from '../database/transaction.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import { buscarEnvioCorreo } from '../repositories/mail.repository.js';

import * as repositorio from '../repositories/sri-control.repository.js';

const verificarPermisos = async (usuarioId, sesionId, rolesPermitidos, cliente) => {
    const usuario = await bloquearUsuario(usuarioId, cliente);

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (!usuario || !usuario.estado || !sesion || !rolesPermitidos.includes(usuario.rol)) {
        throw new AppError(
            'No tiene permisos para realizar esta operacion',
            403,
            'ACCESO_DENEGADO'
        );
    }
};

const comprobanteNoEncontrado = () => {
    return new AppError('Comprobante electronico no encontrado', 404, 'COMPROBANTE_NO_ENCONTRADO');
};

const reintentoNoPermitido = () => {
    return new AppError(
        'El estado actual del comprobante no permite este reintento',
        409,
        'REINTENTO_NO_PERMITIDO'
    );
};

const validarEtapa = (comprobante, tipo) => {
    const estado = comprobante.estadoTributario;

    let permitido = false;

    switch (tipo) {
        case 'FIRMAR_COMPROBANTE':
            permitido = estado === 'GENERADO' && comprobante.xmlGenerado && !comprobante.xmlFirmado;
            break;

        case 'ENVIAR_SRI':
            permitido = estado === 'FIRMADO' && comprobante.xmlFirmado;
            break;

        case 'CONSULTAR_AUTORIZACION':
            permitido = ['ENVIADO', 'EN_PROCESAMIENTO'].includes(estado) && comprobante.xmlFirmado;
            break;

        case 'GENERAR_RIDE':
            permitido =
                estado === 'AUTORIZADO' && comprobante.xmlAutorizado && !comprobante.rideDisponible;
            break;

        case 'ENVIAR_CORREO':
            permitido =
                estado === 'AUTORIZADO' && comprobante.xmlAutorizado && comprobante.rideDisponible;
            break;
    }

    if (!permitido) {
        throw reintentoNoPermitido();
    }
};

const prepararReintentoCorreo = async (id, cliente) => {
    const correo = await buscarEnvioCorreo(id, cliente);

    if (!correo) {
        return;
    }

    if (
        correo.estado !== 'FALLIDO' ||
        !['SMTP_RECHAZO_DEFINITIVO', 'SMTP_RECHAZO_TEMPORAL', 'SMTP_INTENTOS_AGOTADOS'].includes(
            correo.ultimoError
        )
    ) {
        throw new AppError(
            'El correo requiere una verificacion antes de volver a enviarse',
            409,
            'REINTENTO_CORREO_NO_PERMITIDO'
        );
    }

    const actualizado = await repositorio.reactivarCorreo(correo.id, cliente);

    if (!actualizado) {
        throw reintentoNoPermitido();
    }
};

export const consultarEstado = async (id, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(
            usuarioId,
            sesionId,
            [ROLES.ADMINISTRADOR, ROLES.FACTURACION],
            cliente
        );

        const comprobante = await repositorio.buscarEstadoComprobante(id, cliente);

        if (!comprobante) {
            throw comprobanteNoEncontrado();
        }

        const tareas = await repositorio.listarTareasComprobante(id, cliente);

        const eventos = await repositorio.listarEventosComprobante(id, cliente);

        const correo = await repositorio.buscarEstadoCorreo(id, cliente);

        return {
            comprobante,
            tareas,
            eventos,
            correo
        };
    });
};

export const reintentarComprobante = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, [ROLES.ADMINISTRADOR], cliente);

        const tarea = await repositorio.bloquearTareaControl(id, datos.tipo, cliente);

        const comprobante = await repositorio.bloquearComprobanteControl(id, cliente);

        if (!comprobante) {
            throw comprobanteNoEncontrado();
        }

        if (comprobante.ambiente !== 1) {
            throw new AppError(
                'El ambiente del comprobante no esta habilitado',
                409,
                'AMBIENTE_NO_PERMITIDO'
            );
        }

        if (!tarea || tarea.estado !== 'FALLIDA') {
            throw new AppError(
                'Solo se pueden reintentar tareas fallidas',
                409,
                'TAREA_NO_REINTENTABLE'
            );
        }

        validarEtapa(comprobante, datos.tipo);

        if (datos.tipo === 'ENVIAR_CORREO') {
            await prepararReintentoCorreo(id, cliente);
        }

        const nuevosIntentos = datos.tipo === 'CONSULTAR_AUTORIZACION' ? 100 : 5;

        const actualizada = await repositorio.reactivarTarea(tarea.id, nuevosIntentos, cliente);

        if (!actualizada) {
            throw reintentoNoPermitido();
        }

        await repositorio.registrarAuditoriaReintento(
            usuarioId,
            id,
            datos.tipo,
            datos.motivo,
            tarea.intentos,
            cliente
        );

        return {
            comprobanteId: id,
            tarea: actualizada
        };
    });
};
