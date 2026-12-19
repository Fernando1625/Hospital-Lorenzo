import * as servicio from '../services/schedule.service.js';

export const listar = async (req, res) => {
    const datos = await servicio.listarHorarios(req.consultaValidada.medicoId);

    return res.status(200).json({
        exito: true,
        mensaje: 'Horarios consultados correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerHorario(req.parametrosValidados.id);

    return res.status(200).json({
        exito: true,
        mensaje: 'Horario encontrado',
        datos
    });
};

export const crear = async (req, res) => {
    const datos = await servicio.registrarHorario(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Horario registrado correctamente',
        datos
    });
};

export const actualizar = async (req, res) => {
    const datos = await servicio.modificarHorario(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Horario actualizado correctamente',
        datos
    });
};

export const eliminar = async (req, res) => {
    const datos = await servicio.eliminarHorario(
        req.parametrosValidados.id,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Horario eliminado correctamente',
        datos
    });
};

export const disponibilidad = async (req, res) => {
    const datos = await servicio.consultarDisponibilidad(req.consultaValidada);

    return res.status(200).json({
        exito: true,
        mensaje: 'Disponibilidad consultada correctamente',
        datos
    });
};
