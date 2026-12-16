import * as servicio from '../services/auth.service.js';

export const login = async (req, res) => {
    const datos = await servicio.iniciarSesion(req.datosValidados);

    return res.status(200).json({
        exito: true,
        mensaje: 'Inicio de sesion exitoso',
        datos
    });
};

export const refresh = async (req, res) => {
    const datos = await servicio.renovarSesion(req.datosValidados.refreshToken);

    return res.status(200).json({
        exito: true,
        mensaje: 'Sesion renovada correctamente',
        datos
    });
};

export const logout = async (req, res) => {
    const { usuario, sesionId } = req.autenticacion;

    await servicio.cerrarSesion(usuario.id, sesionId);

    return res.status(200).json({
        exito: true,
        mensaje: 'Sesion cerrada correctamente'
    });
};

export const obtenerPerfil = (req, res) => {
    return res.status(200).json({
        exito: true,
        mensaje: 'Usuario autenticado',
        datos: req.autenticacion.usuario
    });
};

export const cambiarContrasena = async (req, res) => {
    await servicio.cambiarContrasena(req.autenticacion.usuario.id, req.datosValidados);

    return res.status(200).json({
        exito: true,
        mensaje: 'Contrasena actualizada. Inicie sesion nuevamente'
    });
};
