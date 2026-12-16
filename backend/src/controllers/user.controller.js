import * as servicio from '../services/user.service.js';

export const listar = async (req, res) => {
    const datos = await servicio.listarUsuarios(req.consultaValidada);

    return res.status(200).json({
        exito: true,
        mensaje: 'Usuarios consultados correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerUsuario(req.parametrosValidados.id);

    return res.status(200).json({
        exito: true,
        mensaje: 'Usuario encontrado',
        datos
    });
};

export const roles = async (_req, res) => {
    const datos = await servicio.obtenerRoles();

    return res.status(200).json({
        exito: true,
        mensaje: 'Roles consultados correctamente',
        datos
    });
};

export const crear = async (req, res) => {
    const datos = await servicio.registrarUsuario(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Usuario registrado correctamente',
        datos
    });
};

export const actualizar = async (req, res) => {
    const datos = await servicio.modificarUsuario(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Usuario actualizado correctamente',
        datos
    });
};

export const cambiarEstado = async (req, res) => {
    const datos = await servicio.cambiarEstadoUsuario(
        req.parametrosValidados.id,
        req.datosValidados.estado,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Estado del usuario actualizado correctamente',
        datos
    });
};

export const restablecer = async (req, res) => {
    await servicio.restablecerContrasena(
        req.parametrosValidados.id,
        req.datosValidados.nuevaContrasena,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Contrasena restablecida correctamente'
    });
};
