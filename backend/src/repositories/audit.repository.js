export const listarAuditoria = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            a.id::text AS id,
            a.usuario_id AS "usuarioId",
            a.accion,
            a.entidad,
            a.entidad_id AS "entidadId",
            a.resultado,
            a.fecha_evento AS "fechaEvento"
        FROM public.auditoria a
        WHERE
            ($1::integer IS NULL OR a.usuario_id = $1)

            AND ($2::text IS NULL OR a.accion = UPPER($2))

            AND ($3::text IS NULL OR a.entidad = UPPER($3))

            AND ($4::text IS NULL OR a.resultado = $4)

            AND (
                $5::date IS NULL
                OR a.fecha_evento >= (
                    $5::date::timestamp
                    AT TIME ZONE 'America/Guayaquil'
                )
            )

            AND (
                $6::date IS NULL
                OR a.fecha_evento < (
                    ($6::date + 1)::timestamp
                    AT TIME ZONE 'America/Guayaquil'
                )
            )

            AND (
                $7::bigint IS NULL
                OR a.id < $7::bigint
            )

        ORDER BY a.id DESC
        LIMIT $8;
        `,
        [
            datos.usuarioId ?? null,
            datos.accion ?? null,
            datos.entidad ?? null,
            datos.resultado ?? null,
            datos.fechaDesde ?? null,
            datos.fechaHasta ?? null,
            datos.cursor ?? null,
            datos.limite + 1
        ]
    );

    return resultado.rows;
};

export const registrarConsultaAuditoria = async (usuarioId, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            resultado
        )
        VALUES (
            $1,
            'CONSULTAR_AUDITORIA',
            'AUDITORIA',
            'EXITOSO'
        );
        `,
        [usuarioId]
    );
};
