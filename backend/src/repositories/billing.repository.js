import { randomBytes } from 'node:crypto';

import { pool } from '../database/pool.js';

const camposFactura = `
    f.id,
    f.numero,
    f.paciente_id AS "pacienteId",
    f.atencion_id AS "atencionId",
    f.paciente_nombre AS "pacienteNombre",
    f.paciente_cedula AS "pacienteCedula",
    f.comprador_nombre AS "compradorNombre",
    f.comprador_identificacion AS "compradorIdentificacion",
    f.comprador_tipo_identificacion AS "compradorTipoIdentificacion",
    f.comprador_direccion AS "compradorDireccion",
    f.comprador_correo AS "compradorCorreo",
    f.fecha_emision AS "fechaEmision",
    f.descripcion,
    f.subtotal,
    f.descuento,
    f.impuestos,
    f.total,
    f.estado,
    f.motivo_anulacion AS "motivoAnulacion",
    f.fecha_anulacion AS "fechaAnulacion",
    f.creado_en AS "creadoEn",
    f.actualizado_en AS "actualizadoEn",
    ce.id AS "comprobanteId",
    ce.estado_tributario AS "estadoTributario",
    ce.ambiente,
    ce.secuencial,
    ce.clave_acceso AS "claveAcceso",
    ce.numero_autorizacion AS "numeroAutorizacion",
    ce.fecha_autorizacion AS "fechaAutorizacion"
`;

const filtroFacturas = `
    WHERE (
        $1::text = ''
        OR STRPOS(
            LOWER(
                CONCAT_WS(
                    ' ',
                    f.numero,
                    f.paciente_nombre,
                    f.paciente_cedula,
                    f.comprador_nombre,
                    f.comprador_identificacion
                )
            ),
            LOWER($1)
        ) > 0
    )
    AND ($2::text = 'todos' OR f.estado = $2)
    AND ($3::integer IS NULL OR f.paciente_id = $3)
    AND (
        $4::date IS NULL
        OR f.fecha_emision >= (
            $4::date::timestamp AT TIME ZONE 'America/Guayaquil'
        )
    )
    AND (
        $5::date IS NULL
        OR f.fecha_emision < (
            ($5::date + 1)::timestamp AT TIME ZONE 'America/Guayaquil'
        )
    )
`;

export const listarFacturas = async (
    buscar,
    estado,
    pacienteId,
    fechaDesde,
    fechaHasta,
    limite,
    desplazamiento,
    cliente = pool
) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposFactura}
        FROM public.facturas f
        LEFT JOIN public.comprobantes_electronicos ce
            ON ce.factura_id = f.id
        ${filtroFacturas}
        ORDER BY f.fecha_emision DESC, f.id DESC
        LIMIT $6 OFFSET $7;
        `,
        [
            buscar,
            estado,
            pacienteId ?? null,
            fechaDesde ?? null,
            fechaHasta ?? null,
            limite,
            desplazamiento
        ]
    );

    return resultado.rows;
};

export const contarFacturas = async (
    buscar,
    estado,
    pacienteId,
    fechaDesde,
    fechaHasta,
    cliente = pool
) => {
    const resultado = await cliente.query(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.facturas f
        ${filtroFacturas};
        `,
        [buscar, estado, pacienteId ?? null, fechaDesde ?? null, fechaHasta ?? null]
    );

    return resultado.rows[0].total;
};

export const buscarFactura = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            ${camposFactura},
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
            ) AS "requiereConciliacionFinanciera"
        FROM public.facturas f
        LEFT JOIN public.comprobantes_electronicos ce
            ON ce.factura_id = f.id
        WHERE f.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearFactura = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposFactura}
        FROM public.facturas f
        LEFT JOIN public.comprobantes_electronicos ce
            ON ce.factura_id = f.id
        WHERE f.id = $1
        FOR UPDATE OF f;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const buscarPacienteFacturacion = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            p.id,
            p.cedula,
            p.nombres,
            p.apellidos,
            p.direccion,
            p.correo,
            p.estado
        FROM public.pacientes p
        WHERE p.id = $1
        FOR SHARE OF p;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const buscarAtencionFacturable = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            a.id,
            a.paciente_id AS "pacienteId",
            a.cita_id AS "citaId",
            c.estado AS "estadoCita"
        FROM public.atenciones a
        LEFT JOIN public.citas c
            ON c.id = a.cita_id
        WHERE a.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const buscarFacturaPorAtencion = async (atencionId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT id, numero, estado
        FROM public.facturas
        WHERE atencion_id = $1;
        `,
        [atencionId]
    );

    return resultado.rows[0] ?? null;
};

export const obtenerMomentoEmision = async (cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            instante AS "fechaEmision",
            TO_CHAR(
                instante AT TIME ZONE 'America/Guayaquil',
                'YYYY-MM-DD'
            ) AS fecha
        FROM (
            SELECT clock_timestamp() AS instante
        ) t;
        `
    );

    return resultado.rows[0];
};

export const buscarImpuestosVigentes = async (impuestoIds, fecha, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            i.id,
            i.nombre,
            i.codigo,
            i.codigo_porcentaje AS "codigoPorcentaje",
            i.tarifa,
            i.vigente_desde AS "vigenteDesde",
            i.vigente_hasta AS "vigenteHasta"
        FROM public.impuestos i
        WHERE i.estado = true
          AND i.vigente_desde <= $2::date
          AND (
              i.vigente_hasta IS NULL
              OR i.vigente_hasta >= $2::date
          )
          AND (
              $1::integer[] IS NULL
              OR i.id = ANY($1::integer[])
          )
        ORDER BY i.codigo, i.codigo_porcentaje
        FOR SHARE OF i;
        `,
        [impuestoIds, fecha]
    );

    return resultado.rows;
};

export const crearFactura = async (datos, cliente) => {
    const numeroTemporal = `TMP-${randomBytes(13).toString('hex')}`;

    const resultado = await cliente.query(
        `
        INSERT INTO public.facturas (
            numero,
            paciente_id,
            atencion_id,
            paciente_nombre,
            paciente_cedula,
            comprador_nombre,
            comprador_identificacion,
            comprador_tipo_identificacion,
            comprador_direccion,
            comprador_correo,
            fecha_emision,
            descripcion,
            subtotal,
            impuestos,
            total,
            descuento
        )
        VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10,
            $11, $12, $13, $14, $15, $16
        )
        RETURNING id;
        `,
        [
            numeroTemporal,
            datos.pacienteId,
            datos.atencionId,
            datos.pacienteNombre,
            datos.pacienteCedula,
            datos.comprador.nombre,
            datos.comprador.identificacion,
            datos.comprador.tipoIdentificacion,
            datos.comprador.direccion,
            datos.comprador.correo,
            datos.fechaEmision,
            datos.descripcion,
            datos.subtotal,
            datos.impuestos,
            datos.total,
            datos.descuento
        ]
    );

    const id = resultado.rows[0].id;

    const numero = `FAC-${String(id).padStart(9, '0')}`;

    const factura = await cliente.query(
        `
        UPDATE public.facturas
        SET numero = $2
        WHERE id = $1
        RETURNING id, numero;
        `,
        [id, numero]
    );

    return factura.rows[0];
};

export const crearDetalleFactura = async (facturaId, detalle, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.detalles_factura (
            factura_id,
            descripcion,
            cantidad,
            precio_unitario,
            descuento
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, subtotal_neto AS subtotal;
        `,
        [facturaId, detalle.descripcion, detalle.cantidad, detalle.precioUnitario, detalle.descuento]
    );

    return resultado.rows[0];
};

export const crearImpuestoDetalle = async (detalleId, impuesto, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.detalles_factura_impuestos (
            detalle_factura_id,
            impuesto_id,
            codigo,
            codigo_porcentaje,
            tarifa,
            base_imponible,
            valor
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7);
        `,
        [
            detalleId,
            impuesto.impuestoId,
            impuesto.codigo,
            impuesto.codigoPorcentaje,
            impuesto.tarifa,
            impuesto.baseImponible,
            impuesto.valor
        ]
    );
};

export const listarDetallesFactura = async (facturaId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            d.id,
            d.factura_id AS "facturaId",
            d.descripcion,
            d.cantidad,
            d.precio_unitario AS "precioUnitario",
            d.descuento,
            d.subtotal_neto AS subtotal
        FROM public.detalles_factura d
        WHERE d.factura_id = $1
        ORDER BY d.id;
        `,
        [facturaId]
    );

    return resultado.rows;
};

export const listarImpuestosFactura = async (facturaId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            i.id,
            i.detalle_factura_id AS "detalleFacturaId",
            i.impuesto_id AS "impuestoId",
            i.codigo,
            i.codigo_porcentaje AS "codigoPorcentaje",
            i.tarifa,
            i.base_imponible AS "baseImponible",
            i.valor
        FROM public.detalles_factura_impuestos i
        INNER JOIN public.detalles_factura d
            ON d.id = i.detalle_factura_id
        WHERE d.factura_id = $1
        ORDER BY i.detalle_factura_id, i.id;
        `,
        [facturaId]
    );

    return resultado.rows;
};

export const buscarPagoFactura = async (facturaId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            p.id,
            p.factura_id AS "facturaId",
            p.fecha_pago AS "fechaPago",
            p.forma_pago AS "formaPago",
            p.referencia,
            p.monto
        FROM public.pagos p
        WHERE p.factura_id = $1;
        `,
        [facturaId]
    );

    return resultado.rows[0] ?? null;
};

export const crearPago = async (facturaId, datos, monto, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.pagos (
            factura_id,
            forma_pago,
            referencia,
            monto
        )
        VALUES ($1, $2, $3, $4)
        RETURNING
            id,
            factura_id AS "facturaId",
            fecha_pago AS "fechaPago",
            forma_pago AS "formaPago",
            referencia,
            monto;
        `,
        [facturaId, datos.formaPago, datos.referencia, monto]
    );

    return resultado.rows[0];
};

export const marcarFacturaPagada = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.facturas f
        SET estado = 'Pagada'
        WHERE f.id = $1
          AND f.estado = 'Pendiente'
          AND EXISTS (
              SELECT 1
              FROM public.pagos p
              WHERE p.factura_id = f.id
                AND p.monto = f.total
          )
        RETURNING f.id, f.estado;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const anularFacturaPendiente = async (id, motivo, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.facturas f
        SET
            estado = 'Anulada',
            motivo_anulacion = $2,
            fecha_anulacion = clock_timestamp()
        WHERE f.id = $1
          AND f.estado = 'Pendiente'
          AND NOT EXISTS (
              SELECT 1
              FROM public.pagos p
              WHERE p.factura_id = f.id
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.comprobantes_electronicos ce
              WHERE ce.factura_id = f.id
          )
        RETURNING
            f.id,
            f.estado,
            f.motivo_anulacion AS "motivoAnulacion",
            f.fecha_anulacion AS "fechaAnulacion";
        `,
        [id, motivo]
    );

    return resultado.rows[0] ?? null;
};

export const registrarAuditoriaFactura = async (usuarioId, facturaId, accion, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'FACTURAS', $3, 'EXITOSO');
        `,
        [usuarioId, accion, facturaId]
    );
};

export const existeNotaCreditoConReserva = async (facturaId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.notas_credito nc
            LEFT JOIN public.comprobantes_electronicos c
                ON c.nota_credito_id = nc.id
            WHERE nc.factura_id = $1
              AND COALESCE(
                  c.estado_tributario,
                  'PENDIENTE'
              ) <> 'ANULADO'
        ) AS existe;
        `,
        [facturaId]
    );

    return resultado.rows[0].existe;
};
