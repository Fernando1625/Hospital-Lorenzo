import * as servicio from '../services/sri.service.js';

export const emitir = async (req, res) => {
    const resultado = await servicio.emitirFactura(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(resultado.creado ? 202 : 200).json({
        exito: true,
        mensaje: resultado.creado
            ? 'Comprobante generado y programado para su procesamiento'
            : 'La factura ya cuenta con un comprobante electronico',
        datos: resultado.comprobante
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerComprobanteFactura(
        req.parametrosValidados.id,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Comprobante electronico consultado correctamente',
        datos
    });
};

const descargarDocumento = async (req, res, tipo) => {
    const documento = await servicio.obtenerDocumentoFactura(
        req.parametrosValidados.id,
        tipo,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');

    res.attachment(documento.nombre);
    res.set('Content-Type', documento.tipoContenido);

    const contenido = Buffer.isBuffer(documento.contenido)
        ? documento.contenido
        : Buffer.from(documento.contenido, 'utf8');

    return res.status(200).send(contenido);
};

export const descargarXml = async (req, res) => descargarDocumento(req, res, 'xml');

export const descargarRide = async (req, res) => descargarDocumento(req, res, 'ride');
