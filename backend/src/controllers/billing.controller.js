import * as servicio from '../services/billing.service.js';

export const listar = async (req, res) => {
    const datos = await servicio.listarFacturas(
        req.consultaValidada,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Facturas consultadas correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerFactura(
        req.parametrosValidados.id,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Factura consultada correctamente',
        datos
    });
};

export const obtenerImpuestos = async (req, res) => {
    const datos = await servicio.obtenerImpuestos(
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Impuestos vigentes consultados correctamente',
        datos
    });
};

export const crear = async (req, res) => {
    const datos = await servicio.registrarFactura(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Factura interna registrada correctamente',
        datos
    });
};

export const registrarPago = async (req, res) => {
    const datos = await servicio.registrarPago(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Pago registrado correctamente',
        datos
    });
};

export const anular = async (req, res) => {
    const datos = await servicio.anularFactura(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Factura interna anulada correctamente',
        datos
    });
};
