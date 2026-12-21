import * as servicio from '../services/credit-note.service.js';

export const emitir = async (req, res) => {
    const resultado = await servicio.emitirNotaCredito(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(resultado.creada ? 202 : 200).json({
        exito: true,

        mensaje: resultado.creada
            ? 'Nota de credito generada correctamente'
            : 'La nota de credito ya fue registrada',

        datos: resultado.notaCredito
    });
};

export const listar = async (req, res) => {
    const datos = await servicio.listarNotasCredito(
        req.parametrosValidados.id,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Notas de credito consultadas correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerNotaCredito(
        req.parametrosValidados.id,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Nota de credito encontrada',
        datos
    });
};

const descargar = async (req, res, tipo) => {
    const documento = await servicio.obtenerDocumentoNotaCredito(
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

export const descargarXml = async (req, res) => descargar(req, res, 'xml');

export const descargarRide = async (req, res) => descargar(req, res, 'ride');
