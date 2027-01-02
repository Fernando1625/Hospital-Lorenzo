import * as servicio from '../services/clinical.service.js';

export const obtenerHistorial = async (req, res) => {
    const datos = await servicio.obtenerHistorialPaciente(
        req.parametrosValidados.pacienteId,
        req.consultaValidada,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Historial clinico consultado correctamente',
        datos
    });
};

export const obtenerAtencion = async (req, res) => {
    const datos = await servicio.obtenerAtencion(
        req.parametrosValidados.id,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Atencion consultada correctamente',
        datos
    });
};

export const crearAtencion = async (req, res) => {
    const datos = await servicio.registrarAtencion(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Atencion registrada y cita finalizada correctamente',
        datos
    });
};

export const crearRectificacion = async (req, res) => {
    const datos = await servicio.rectificarAtencion(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Rectificacion registrada correctamente',
        datos
    });
};

export const obtenerAntecedentes = async (req, res) => {
    const datos = await servicio.obtenerAntecedentesPaciente(
        req.parametrosValidados.pacienteId,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Antecedentes clinicos consultados correctamente',
        datos
    });
};

export const actualizarAntecedentes = async (req, res) => {
    const datos = await servicio.actualizarAntecedentesPaciente(
        req.parametrosValidados.pacienteId,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Antecedentes clinicos actualizados correctamente',
        datos
    });
};
