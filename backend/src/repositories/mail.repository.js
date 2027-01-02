export const buscarEnvioCorreo = async (comprobanteId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            id,
            comprobante_id AS "comprobanteId",
            destinatario,
            asunto,
            estado,
            intentos,
            identificador_mensaje AS "identificadorMensaje",
            ultimo_error AS "ultimoError"
        FROM public.envios_correo
        WHERE comprobante_id = $1
        ORDER BY id DESC
        LIMIT 1
        FOR UPDATE
        `,
        [comprobanteId]
    );

    return resultado.rows[0] ?? null;
};

export const crearEnvioCorreo = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.envios_correo (
            comprobante_id,
            destinatario,
            asunto
        )
        VALUES ($1, $2, $3)
        RETURNING id, destinatario, asunto, estado, intentos
        `,
        [datos.comprobanteId, datos.destinatario, datos.asunto]
    );

    return resultado.rows[0];
};

export const iniciarEnvioCorreo = async (id, identificadorMensaje, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.envios_correo
        SET estado = 'PROCESANDO',
            intentos = intentos + 1,
            identificador_mensaje = $2,
            proximo_intento = NULL,
            ultimo_error = NULL
        WHERE id = $1
          AND estado = 'PENDIENTE'
        RETURNING id
        `,
        [id, identificadorMensaje]
    );

    return resultado.rows[0] ?? null;
};

export const actualizarResultadoCorreo = async (
    id,
    estado,
    codigoError,
    segundosEspera,
    cliente
) => {
    const resultado = await cliente.query(
        `
        UPDATE public.envios_correo
        SET estado = $2::varchar,
            ultimo_error = $3,
            fecha_envio = CASE
                WHEN $2::varchar = 'ENVIADO' THEN clock_timestamp()
                ELSE NULL
            END,
            proximo_intento = CASE
                WHEN $2::varchar = 'PENDIENTE'
                THEN clock_timestamp() +
                    ($4::integer * INTERVAL '1 second')
                ELSE NULL
            END
        WHERE id = $1
          AND estado = 'PROCESANDO'
        RETURNING id, estado
        `,
        [id, estado, codigoError, segundosEspera]
    );

    return resultado.rows[0] ?? null;
};

export const marcarEnvioCorreoAgotado = async (comprobanteId, cliente) => {
    await cliente.query(
        `
        UPDATE public.envios_correo
        SET estado = 'FALLIDO',
            proximo_intento = NULL,
            ultimo_error = CASE
                WHEN estado = 'PROCESANDO'
                    THEN 'SMTP_ENVIO_INCIERTO'
                ELSE 'SMTP_INTENTOS_AGOTADOS'
            END
        WHERE comprobante_id = $1
          AND estado IN ('PENDIENTE', 'PROCESANDO')
        `,
        [comprobanteId]
    );
};

export const registrarAutorizacionCorreoPruebas = async (datos, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.autorizaciones_correo_pruebas (
            factura_id,
            comprobante_id,
            usuario_id,
            destinatario
        )
        VALUES ($1, $2, $3, $4);
        `,
        [datos.facturaId, datos.comprobanteId, datos.usuarioId, datos.destinatario]
    );
};

export const cancelarEnvioCorreoSinAutorizacion = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.envios_correo
        SET estado = 'FALLIDO',
            ultimo_error = 'SMTP_DESTINATARIO_NO_AUTORIZADO',
            fecha_envio = NULL,
            proximo_intento = NULL
        WHERE id = $1
          AND estado = 'PENDIENTE'
        RETURNING id;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const buscarCompradorCorreoComprobante = async (comprobanteId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            f.comprador_correo AS "compradorCorreo",
            CASE WHEN original.id IS NOT NULL THEN a.destinatario END AS "correoAutorizadoPruebas"
        FROM public.comprobantes_electronicos c
        LEFT JOIN public.notas_credito nc
            ON nc.id = c.nota_credito_id
        INNER JOIN public.facturas f
            ON f.id = COALESCE(c.factura_id, nc.factura_id)
        LEFT JOIN public.autorizaciones_correo_pruebas a
            ON a.factura_id = f.id
           AND a.ambiente = 1
        LEFT JOIN public.comprobantes_electronicos original
            ON original.id = a.comprobante_id
           AND original.factura_id = f.id
           AND original.tipo_comprobante = '01'
           AND original.ambiente = 1
        WHERE c.id = $1
          AND c.ambiente = 1;
        `,
        [comprobanteId]
    );

    return resultado.rows[0] ?? null;
};
