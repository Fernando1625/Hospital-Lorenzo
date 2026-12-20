export const listarPacientesFacturacion = async (datos, cliente) => {
    const desplazamiento = (datos.pagina - 1) * datos.limite;

    const resultado = await cliente.query(
        `
        SELECT
            p.id,
            p.cedula,
            p.nombres,
            p.apellidos
        FROM public.pacientes p
        WHERE p.estado = true
          AND (
              $1::text = ''
              OR STRPOS(
                  LOWER(CONCAT_WS(' ', p.cedula, p.nombres, p.apellidos)),
                  LOWER($1)
              ) > 0
          )
        ORDER BY p.apellidos, p.nombres, p.id
        LIMIT $2 OFFSET $3;
        `,
        [datos.buscar, datos.limite + 1, desplazamiento]
    );

    return {
        pacientes: resultado.rows.slice(0, datos.limite),
        pagina: datos.pagina,
        hayMas: resultado.rows.length > datos.limite
    };
};

export const listarAtencionesFacturables = async (pacienteId, datos, cliente) => {
    const desplazamiento = (datos.pagina - 1) * datos.limite;

    const resultado = await cliente.query(
        `
        SELECT
            a.id,
            a.paciente_id AS "pacienteId",
            a.cita_id AS "citaId",
            a.fecha_atencion AS "fechaAtencion"
        FROM public.atenciones a
        LEFT JOIN public.citas c
            ON c.id = a.cita_id
        WHERE a.paciente_id = $1
          AND (
              a.cita_id IS NULL
              OR c.estado = 'Atendida'
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.facturas f
              WHERE f.atencion_id = a.id
          )
        ORDER BY a.fecha_atencion DESC, a.id DESC
        LIMIT $2 OFFSET $3;
        `,
        [pacienteId, datos.limite + 1, desplazamiento]
    );

    return {
        atenciones: resultado.rows.slice(0, datos.limite),
        pagina: datos.pagina,
        hayMas: resultado.rows.length > datos.limite
    };
};

export const registrarAuditoriaConsulta = async (usuarioId, pacienteId, accion, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'PACIENTES', $3, 'EXITOSO');
        `,
        [usuarioId, accion, pacienteId]
    );
};
