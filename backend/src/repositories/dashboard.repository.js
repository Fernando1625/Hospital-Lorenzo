export const obtenerFechaDashboard = async cliente => {
    const resultado = await cliente.query(`
        SELECT
            CURRENT_TIMESTAMP AS "generadoEn",
            TO_CHAR(
                CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',
                'YYYY-MM-DD'
            ) AS "fechaActual";
    `);

    return resultado.rows[0];
};

export const resumenPacientes = async (medicoUsuarioId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            COUNT(*)::integer AS total,
            COUNT(*) FILTER (WHERE p.estado = true)::integer AS activos,
            COUNT(*) FILTER (WHERE p.estado = false)::integer AS inactivos
        FROM public.pacientes p
        WHERE (
            $1::integer IS NULL
            OR EXISTS (
                SELECT 1
                FROM public.citas c
                INNER JOIN public.medicos m
                    ON m.id = c.medico_id
                WHERE c.paciente_id = p.id
                  AND m.usuario_id = $1
                  AND m.estado = true
            )
        );
        `,
        [medicoUsuarioId]
    );

    return resultado.rows[0];
};

export const resumenMedicos = async cliente => {
    const resultado = await cliente.query(`
        SELECT
            COUNT(*)::integer AS total,
            COUNT(*) FILTER (WHERE estado = true)::integer AS activos,
            COUNT(*) FILTER (WHERE estado = false)::integer AS inactivos
        FROM public.medicos;
    `);

    return resultado.rows[0];
};

export const resumenCitas = async (medicoUsuarioId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            COUNT(*)::integer AS total,

            COUNT(*) FILTER (
                WHERE c.estado = 'Programada'
            )::integer AS programadas,

            COUNT(*) FILTER (
                WHERE c.estado = 'Confirmada'
            )::integer AS confirmadas,

            COUNT(*) FILTER (
                WHERE c.estado = 'En atención'
            )::integer AS "enAtencion",

            COUNT(*) FILTER (
                WHERE c.estado = 'Atendida'
            )::integer AS atendidas,

            COUNT(*) FILTER (
                WHERE c.estado = 'Cancelada'
            )::integer AS canceladas,

            COUNT(*) FILTER (
                WHERE c.estado = 'No asistió'
            )::integer AS "noAsistio",

            COUNT(*) FILTER (
                WHERE c.fecha = (
                    CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil'
                )::date
            )::integer AS hoy

        FROM public.citas c
        INNER JOIN public.medicos m
            ON m.id = c.medico_id
        WHERE (
            $1::integer IS NULL
            OR (
                m.usuario_id = $1
                AND m.estado = true
            )
        );
        `,
        [medicoUsuarioId]
    );

    return resultado.rows[0];
};

export const resumenAtenciones = async (medicoUsuarioId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            COUNT(*)::integer AS total,

            COUNT(*) FILTER (
                WHERE (
                    a.fecha_atencion AT TIME ZONE 'America/Guayaquil'
                )::date = (
                    CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil'
                )::date
            )::integer AS hoy

        FROM public.atenciones a
        INNER JOIN public.medicos m
            ON m.id = a.medico_id
        WHERE (
            $1::integer IS NULL
            OR (
                m.usuario_id = $1
                AND m.estado = true
            )
        );
        `,
        [medicoUsuarioId]
    );

    return resultado.rows[0];
};

export const resumenFacturacion = async cliente => {
    const resultado = await cliente.query(`
        WITH facturas_control AS (
            SELECT
                f.estado,
                f.total,
                EXISTS (
                    SELECT 1
                    FROM public.notas_credito nc
                    LEFT JOIN public.comprobantes_electronicos c
                        ON c.nota_credito_id = nc.id
                    WHERE nc.factura_id = f.id
                      AND COALESCE(
                          c.estado_tributario,
                          'PENDIENTE'
                      ) <> 'ANULADO'
                ) AS requiere_conciliacion
            FROM public.facturas f
        ),
        resumen_facturas AS (
            SELECT
                COUNT(*)::integer AS total,

                COUNT(*) FILTER (
                    WHERE estado = 'Pagada'
                )::integer AS pagadas,

                COUNT(*) FILTER (
                    WHERE estado = 'Pendiente'
                )::integer AS pendientes,

                COUNT(*) FILTER (
                    WHERE estado = 'Anulada'
                )::integer AS anuladas,

                COUNT(*) FILTER (
                    WHERE estado = 'Pendiente'
                      AND requiere_conciliacion
                )::integer AS "pendientesConciliacion",

                COALESCE(
                    SUM(total) FILTER (
                        WHERE estado = 'Pendiente'
                    ),
                    0.00
                )::text AS "montoPendienteBruto",

                COALESCE(
                    SUM(total) FILTER (
                        WHERE estado = 'Pendiente'
                          AND NOT requiere_conciliacion
                    ),
                    0.00
                )::text AS "montoPendienteSinNotasCredito",

                COALESCE(
                    SUM(total) FILTER (
                        WHERE estado = 'Pendiente'
                          AND requiere_conciliacion
                    ),
                    0.00
                )::text AS "montoPendienteConciliacion"

            FROM facturas_control
        ),
        resumen_pagos AS (
            SELECT
                COUNT(*)::integer AS "totalPagos",

                COALESCE(
                    SUM(p.monto),
                    0.00
                )::text AS "montoPagado",

                COALESCE(
                    SUM(p.monto) FILTER (
                        WHERE (
                            p.fecha_pago AT TIME ZONE 'America/Guayaquil'
                        )::date = (
                            CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil'
                        )::date
                    ),
                    0.00
                )::text AS "montoPagadoHoy",

                COALESCE(
                    SUM(p.monto) FILTER (
                        WHERE DATE_TRUNC(
                            'month',
                            p.fecha_pago AT TIME ZONE 'America/Guayaquil'
                        ) = DATE_TRUNC(
                            'month',
                            CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil'
                        )
                    ),
                    0.00
                )::text AS "montoPagadoMes"

            FROM public.pagos p
        )
        SELECT
            resumen_facturas.*,
            resumen_pagos.*
        FROM resumen_facturas
        CROSS JOIN resumen_pagos;
    `);

    return resultado.rows[0];
};

export const resumenComprobantes = async cliente => {
    const resultado = await cliente.query(`
        SELECT
            c.ambiente,
            c.tipo_comprobante AS "tipoComprobante",
            c.estado_tributario AS "estadoTributario",
            COUNT(*)::integer AS total,

            CASE
                WHEN c.tipo_comprobante = '04'
                 AND c.estado_tributario = 'AUTORIZADO'
                THEN COALESCE(SUM(nc.total), 0.00)::text
                ELSE NULL
            END AS "montoNotasCreditoAutorizadas"

        FROM public.comprobantes_electronicos c
        LEFT JOIN public.notas_credito nc
            ON nc.id = c.nota_credito_id

        GROUP BY
            c.ambiente,
            c.tipo_comprobante,
            c.estado_tributario

        ORDER BY
            c.ambiente,
            c.tipo_comprobante,
            c.estado_tributario;
    `);

    return resultado.rows;
};
