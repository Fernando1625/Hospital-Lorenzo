import * as servicio from '../services/appointment.service.js';

export const listar = async (req, res) => {
    const datos = await servicio.listarCitas(req.consultaValidada, req.autenticacion.usuario);

    return res.status(200).json({
        exito: true,
        mensaje: 'Citas consultadas correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerCita(req.parametrosValidados.id, req.autenticacion.usuario);

    return res.status(200).json({
        exito: true,
        mensaje: 'Cita encontrada',
        datos
    });
};

export const crear = async (req, res) => {
    const datos = await servicio.registrarCita(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Cita registrada correctamente',
        datos
    });
};

export const reprogramar = async (req, res) => {
    const datos = await servicio.reprogramarCita(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Cita reprogramada correctamente',
        datos
    });
};

export const cambiarEstado = async (req, res) => {
    const datos = await servicio.cambiarEstadoCita(
        req.parametrosValidados.id,
        req.datosValidados.estado,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Estado de la cita actualizado correctamente',
        datos
    });
};

export const disponibilidad = async (req, res) => {
    const datos = await servicio.consultarDisponibilidadCita(req.consultaValidada);

    return res.status(200).json({
        exito: true,
        mensaje: 'Disponibilidad de citas consultada correctamente',
        datos
    });
};
