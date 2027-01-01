import { pool } from '../database/pool.js';

const camposComprobante = `
    c.id,
    c.punto_emision_id AS "puntoEmisionId",
    c.factura_id AS "facturaId",
    c.nota_credito_id AS "notaCreditoId",
    c.tipo_comprobante AS "tipoComprobante",
    c.ambiente,
    c.tipo_emision AS "tipoEmision",
    c.secuencial,
    c.clave_acceso AS "claveAcceso",
    c.version_xml AS "versionXml",
    c.fecha_emision AS "fechaEmision",
    c.estado_tributario AS "estadoTributario",
    c.numero_autorizacion AS "numeroAutorizacion",
    c.fecha_autorizacion AS "fechaAutorizacion",
    c.creado_en AS "creadoEn",
    c.actualizado_en AS "actualizadoEn"
`;

export const buscarPuntoEmisionActivo = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            p.id AS "puntoEmisionId",
            p.codigo AS "puntoEmision",
            e.id AS "establecimientoId",
            e.codigo AS establecimiento,
            e.direccion AS "direccionEstablecimiento",
            em.id AS "emisorId",
            em.ruc,
            em.razon_social AS "razonSocial",
            em.nombre_comercial AS "nombreComercial",
            em.direccion_matriz AS "direccionMatriz",
            em.obligado_contabilidad AS "obligadoContabilidad",
            em.contribuyente_especial AS "contribuyenteEspecial"
        FROM public.puntos_emision p
        INNER JOIN public.establecimientos e
            ON e.id = p.establecimiento_id
        INNER JOIN public.configuracion_emisor em
            ON em.id = e.emisor_id
        WHERE p.id = $1
          AND p.estado = true
          AND e.estado = true
          AND em.estado = true
        FOR SHARE OF p, e, em;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const reservarSecuencial = async (puntoEmisionId, tipoComprobante, ambiente, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.secuenciales_comprobantes
        SET ultimo_secuencial = ultimo_secuencial + 1
        WHERE punto_emision_id = $1
          AND tipo_comprobante = $2
          AND ambiente = $3
          AND ultimo_secuencial < 999999999
        RETURNING ultimo_secuencial AS secuencial;
        `,
        [puntoEmisionId, tipoComprobante, ambiente]
    );

    return resultado.rows[0] ?? null;
};

export const buscarComprobantePorFactura = async (facturaId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposComprobante}
        FROM public.comprobantes_electronicos c
        WHERE c.factura_id = $1;
        `,
        [facturaId]
    );

    return resultado.rows[0] ?? null;
};

export const buscarComprobantePorNotaCredito = async (notaCreditoId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposComprobante}
        FROM public.comprobantes_electronicos c
        WHERE c.nota_credito_id = $1;
        `,
        [notaCreditoId]
    );

    return resultado.rows[0] ?? null;
};

export const buscarComprobante = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposComprobante}
        FROM public.comprobantes_electronicos c
        WHERE c.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const buscarComprobanteProcesamiento = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            ${camposComprobante},
            c.xml_generado AS "xmlGenerado",
            c.xml_firmado AS "xmlFirmado",
            c.xml_autorizado AS "xmlAutorizado",
            (c.ride_pdf IS NOT NULL) AS "rideDisponible"
        FROM public.comprobantes_electronicos c
        WHERE c.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearComprobante = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            ${camposComprobante},
            c.xml_generado AS "xmlGenerado",
            c.xml_firmado AS "xmlFirmado",
            c.xml_autorizado AS "xmlAutorizado",
            (c.ride_pdf IS NOT NULL) AS "rideDisponible"
        FROM public.comprobantes_electronicos c
        WHERE c.id = $1
        FOR UPDATE OF c;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const crearComprobante = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.comprobantes_electronicos (
            punto_emision_id,
            factura_id,
            nota_credito_id,
            tipo_comprobante,
            ambiente,
            tipo_emision,
            secuencial,
            clave_acceso,
            version_xml,
            fecha_emision,
            estado_tributario,
            xml_generado
        )
        VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, 'GENERADO', $11
        )
        RETURNING id;
        `,
        [
            datos.puntoEmisionId,
            datos.facturaId ?? null,
            datos.notaCreditoId ?? null,
            datos.tipoComprobante,
            datos.ambiente,
            datos.tipoEmision,
            datos.secuencial,
            datos.claveAcceso,
            datos.versionXml,
            datos.fechaEmision,
            datos.xmlGenerado
        ]
    );

    return buscarComprobante(resultado.rows[0].id, cliente);
};

export const guardarXmlFirmado = async (id, xmlFirmado, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.comprobantes_electronicos
        SET
            xml_firmado = $2,
            estado_tributario = 'FIRMADO'
        WHERE id = $1
          AND estado_tributario = 'GENERADO'
        RETURNING id;
        `,
        [id, xmlFirmado]
    );

    return resultado.rows[0] ?? null;
};

export const marcarComprobanteEnviado = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.comprobantes_electronicos
        SET estado_tributario = 'ENVIADO'
        WHERE id = $1
          AND estado_tributario IN (
              'FIRMADO',
              'EN_PROCESAMIENTO'
          )
        RETURNING id;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const marcarComprobanteEnProcesamiento = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.comprobantes_electronicos
        SET estado_tributario = 'EN_PROCESAMIENTO'
        WHERE id = $1
          AND estado_tributario IN (
              'FIRMADO',
              'ENVIADO',
              'EN_PROCESAMIENTO'
          )
        RETURNING id;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const guardarAutorizacion = async (id, datos, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.comprobantes_electronicos
        SET
            estado_tributario = 'AUTORIZADO',
            numero_autorizacion = $2,
            fecha_autorizacion = $3,
            xml_autorizado = $4
        WHERE id = $1
          AND clave_acceso = $2
          AND estado_tributario IN (
              'FIRMADO',
              'ENVIADO',
              'EN_PROCESAMIENTO'
          )
        RETURNING id;
        `,
        [id, datos.numeroAutorizacion, datos.fechaAutorizacion, datos.xmlAutorizado]
    );

    return resultado.rows[0] ?? null;
};

export const marcarComprobanteRechazado = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.comprobantes_electronicos
        SET estado_tributario = 'RECHAZADO'
        WHERE id = $1
          AND estado_tributario IN (
              'FIRMADO',
              'ENVIADO',
              'EN_PROCESAMIENTO'
          )
        RETURNING id;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const guardarRide = async (id, documento, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.comprobantes_electronicos
        SET ride_pdf = $2
        WHERE id = $1
          AND estado_tributario = 'AUTORIZADO'
          AND ride_pdf IS NULL
        RETURNING id;
        `,
        [id, documento]
    );

    return resultado.rows[0] ?? null;
};

export const obtenerDocumentosAutorizados = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            c.id,
            c.clave_acceso AS "claveAcceso",
            c.xml_autorizado AS "xmlAutorizado",
            c.ride_pdf AS "ridePdf"
        FROM public.comprobantes_electronicos c
        WHERE c.id = $1
          AND c.estado_tributario = 'AUTORIZADO';
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const registrarEvento = async (comprobanteId, datos, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.eventos_comprobantes (
            comprobante_id,
            tipo_evento,
            codigo_respuesta,
            mensaje,
            informacion_adicional
        )
        VALUES ($1, $2, $3, $4, $5);
        `,
        [
            comprobanteId,
            datos.tipoEvento,
            datos.codigoRespuesta ?? null,
            datos.mensaje ?? null,
            datos.informacionAdicional ?? null
        ]
    );
};
