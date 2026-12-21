import { pool } from '../database/pool.js';

export const buscarEstadoComprobante = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            c.id,
            c.tipo_comprobante AS "tipoComprobante",
            c.factura_id AS "facturaId",
            c.nota_credito_id AS "notaCreditoId",
            c.ambiente,
            c.secuencial,
            c.clave_acceso AS "claveAcceso",
            c.estado_tributario AS "estadoTributario",
            c.numero_autorizacion AS "numeroAutorizacion",
            c.fecha_autorizacion AS "fechaAutorizacion",
            c.fecha_emision AS "fechaEmision",
            c.xml_autorizado IS NOT NULL AS "xmlDisponible",
            c.ride_pdf IS NOT NULL AS "rideDisponible",
            f.estado AS "estadoFinanciero"
        FROM public.comprobantes_electronicos c
        LEFT JOIN public.notas_credito nc
            ON nc.id = c.nota_credito_id
        LEFT JOIN public.facturas f
            ON f.id = COALESCE(c.factura_id, nc.factura_id)
        WHERE c.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const listarTareasComprobante = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            id,
            tipo,
            estado,
            intentos,
            max_intentos AS "maxIntentos",
            disponible_desde AS "disponibleDesde",
            CASE
                WHEN ultimo_error ~ '^[A-Z0-9_]{1,100}$'
                THEN ultimo_error
                ELSE NULL
            END AS "ultimoError",
            completado_en AS "completadoEn"
        FROM public.tareas_pendientes
        WHERE datos->>'comprobanteId' = $1::text
        ORDER BY id;
        `,
        [id]
    );

    return resultado.rows;
};

export const listarEventosComprobante = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            id,
            tipo_evento AS "tipoEvento",
            codigo_respuesta AS "codigoRespuesta",
            fecha_evento AS "fechaEvento"
        FROM public.eventos_comprobantes
        WHERE comprobante_id = $1
        ORDER BY fecha_evento DESC, id DESC
        LIMIT 50;
        `,
        [id]
    );

    return resultado.rows;
};

export const buscarEstadoCorreo = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            id,
            estado,
            intentos,
            proximo_intento AS "proximoIntento",
            fecha_envio AS "fechaEnvio",
            CASE
                WHEN ultimo_error ~ '^[A-Z0-9_]{1,100}$'
                THEN ultimo_error
                ELSE NULL
            END AS "ultimoError"
        FROM public.envios_correo
        WHERE comprobante_id = $1
        ORDER BY id DESC
        LIMIT 1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearTareaControl = async (id, tipo, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            id,
            tipo,
            estado,
            intentos,
            max_intentos AS "maxIntentos"
        FROM public.tareas_pendientes
        WHERE clave_idempotencia = $1
          AND tipo = $2
          AND datos->>'comprobanteId' = $3::text
        FOR UPDATE;
        `,
        [`${tipo}:${id}`, tipo, id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearComprobanteControl = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            id,
            ambiente,
            estado_tributario AS "estadoTributario",
            xml_generado IS NOT NULL AS "xmlGenerado",
            xml_firmado IS NOT NULL AS "xmlFirmado",
            xml_autorizado IS NOT NULL AS "xmlAutorizado",
            ride_pdf IS NOT NULL AS "rideDisponible"
        FROM public.comprobantes_electronicos
        WHERE id = $1
        FOR UPDATE;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const reactivarTarea = async (id, nuevosIntentos, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.tareas_pendientes
        SET
            estado = 'PENDIENTE',
            max_intentos = intentos + $2,
            disponible_desde = clock_timestamp(),
            bloqueado_hasta = NULL,
            token_bloqueo = NULL,
            ultimo_error = NULL,
            completado_en = NULL
        WHERE id = $1
          AND estado = 'FALLIDA'
        RETURNING
            id,
            tipo,
            estado,
            intentos,
            max_intentos AS "maxIntentos";
        `,
        [id, nuevosIntentos]
    );

    return resultado.rows[0] ?? null;
};

export const reactivarCorreo = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.envios_correo
        SET
            estado = 'PENDIENTE',
            proximo_intento = clock_timestamp(),
            fecha_envio = NULL,
            ultimo_error = NULL
        WHERE id = $1
          AND estado = 'FALLIDO'
          AND ultimo_error IN (
              'SMTP_RECHAZO_DEFINITIVO',
              'SMTP_RECHAZO_TEMPORAL',
              'SMTP_INTENTOS_AGOTADOS'
          )
        RETURNING id;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const registrarAuditoriaReintento = async (
    usuarioId,
    comprobanteId,
    tipo,
    motivo,
    intentosPrevios,
    cliente
) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES (
            $1,
            $2,
            'COMPROBANTES_ELECTRONICOS',
            $3,
            'EXITOSO'
        );
        `,
        [usuarioId, `REINTENTAR_${tipo}`, comprobanteId]
    );

    await cliente.query(
        `
        INSERT INTO public.eventos_comprobantes (
            comprobante_id,
            tipo_evento,
            mensaje,
            informacion_adicional
        )
        VALUES ($1, 'REINTENTO_MANUAL', $2, $3);
        `,
        [
            comprobanteId,
            motivo,
            JSON.stringify({
                usuarioId,
                tipo,
                intentosPrevios
            })
        ]
    );
};
