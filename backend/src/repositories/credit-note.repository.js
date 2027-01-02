import { pool } from '../database/pool.js';

const SELECCION_NOTA_CREDITO = `
    SELECT
        n.id,
        n.factura_id AS "facturaId",
        n.motivo,
        n.fecha_emision AS "fechaEmision",
        n.subtotal,
        n.descuento,
        n.impuestos,
        n.total,
        n.clave_idempotencia AS "claveIdempotencia",
        n.huella_solicitud AS "huellaSolicitud",

        c.id AS "comprobanteId",
        c.clave_acceso AS "claveAcceso",
        c.estado_tributario AS "estadoTributario",
        c.numero_autorizacion AS "numeroAutorizacion",
        c.fecha_autorizacion AS "fechaAutorizacion",
        (c.ride_pdf IS NOT NULL) AS "rideDisponible"

    FROM public.notas_credito AS n

    LEFT JOIN public.comprobantes_electronicos AS c
        ON c.nota_credito_id = n.id
`;

export const buscarNotaCredito = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        ${SELECCION_NOTA_CREDITO}
        WHERE n.id = $1
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const buscarNotaCreditoPorClave = async (claveIdempotencia, cliente) => {
    const resultado = await cliente.query(
        `
        ${SELECCION_NOTA_CREDITO}
        WHERE n.clave_idempotencia = $1
        `,
        [claveIdempotencia]
    );

    return resultado.rows[0] ?? null;
};

export const listarNotasCreditoFactura = async (facturaId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        ${SELECCION_NOTA_CREDITO}
        WHERE n.factura_id = $1
        ORDER BY n.fecha_emision DESC, n.id DESC
        `,
        [facturaId]
    );

    return resultado.rows;
};

export const listarDetallesOriginalesParaCredito = async (facturaId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            d.id,
            d.factura_id AS "facturaId",
            d.descripcion,
            d.cantidad,
            d.precio_unitario AS "precioUnitario",
            d.descuento,
            d.subtotal_neto AS subtotal,

            COALESCE(
                (
                    SELECT SUM(dnc.cantidad)
                    FROM public.detalles_nota_credito AS dnc

                    JOIN public.notas_credito AS nc
                        ON nc.id = dnc.nota_credito_id

                    LEFT JOIN public.comprobantes_electronicos AS ce
                        ON ce.nota_credito_id = nc.id

                    WHERE dnc.detalle_factura_id = d.id
                      AND COALESCE(
                          ce.estado_tributario,
                          'PENDIENTE'
                      ) <> 'ANULADO'
                ),
                0
            ) AS "cantidadAcreditada"

        FROM public.detalles_factura AS d

        WHERE d.factura_id = $1

        ORDER BY d.id
        `,
        [facturaId]
    );

    return resultado.rows;
};

export const listarImpuestosOriginalesParaCredito = async (facturaId, cliente) => {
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
            i.valor,

            COALESCE(
                acreditado.base_imponible,
                0
            ) AS "baseAcreditada",

            COALESCE(
                acreditado.valor,
                0
            ) AS "valorAcreditado"

        FROM public.detalles_factura_impuestos AS i

        JOIN public.detalles_factura AS d
            ON d.id = i.detalle_factura_id

        LEFT JOIN LATERAL (
            SELECT
                SUM(dnci.base_imponible) AS base_imponible,
                SUM(dnci.valor) AS valor

            FROM public.detalles_nota_credito_impuestos AS dnci

            JOIN public.detalles_nota_credito AS dnc
                ON dnc.id = dnci.detalle_nota_credito_id

            JOIN public.notas_credito AS nc
                ON nc.id = dnc.nota_credito_id

            LEFT JOIN public.comprobantes_electronicos AS ce
                ON ce.nota_credito_id = nc.id

            WHERE dnc.detalle_factura_id = i.detalle_factura_id
              AND dnci.impuesto_id = i.impuesto_id
              AND dnci.codigo = i.codigo
              AND COALESCE(
                  ce.estado_tributario,
                  'PENDIENTE'
              ) <> 'ANULADO'
        ) AS acreditado ON TRUE

        WHERE d.factura_id = $1

        ORDER BY i.detalle_factura_id, i.id
        `,
        [facturaId]
    );

    return resultado.rows;
};

export const crearNotaCredito = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.notas_credito (
            factura_id,
            motivo,
            fecha_emision,
            subtotal,
            impuestos,
            total,
            clave_idempotencia,
            huella_solicitud,
            descuento
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)

        RETURNING
            id,
            factura_id AS "facturaId",
            motivo,
            fecha_emision AS "fechaEmision",
            subtotal,
            impuestos,
            total,
            descuento
        `,
        [
            datos.facturaId,
            datos.motivo,
            datos.fechaEmision,
            datos.subtotal,
            datos.impuestos,
            datos.total,
            datos.claveIdempotencia,
            datos.huellaSolicitud,
            datos.descuento
        ]
    );

    return resultado.rows[0];
};

export const crearDetalleNotaCredito = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.detalles_nota_credito (
            nota_credito_id,
            factura_id,
            detalle_factura_id,
            descripcion,
            cantidad,
            precio_unitario,
            descuento
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)

        RETURNING
            id,
            nota_credito_id AS "notaCreditoId",
            detalle_factura_id AS "detalleFacturaId",
            descripcion,
            cantidad,
            precio_unitario AS "precioUnitario",
            descuento,
            subtotal_neto AS subtotal
        `,
        [
            datos.notaCreditoId,
            datos.facturaId,
            datos.detalleFacturaId,
            datos.descripcion,
            datos.cantidad,
            datos.precioUnitario,
            datos.descuento
        ]
    );

    return resultado.rows[0];
};

export const crearImpuestoDetalleNotaCredito = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.detalles_nota_credito_impuestos (
            detalle_nota_credito_id,
            impuesto_id,
            codigo,
            codigo_porcentaje,
            tarifa,
            base_imponible,
            valor
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)

        RETURNING id
        `,
        [
            datos.detalleNotaCreditoId,
            datos.impuestoId,
            datos.codigo,
            datos.codigoPorcentaje,
            datos.tarifa,
            datos.baseImponible,
            datos.valor
        ]
    );

    return resultado.rows[0];
};

export const listarDetallesNotaCredito = async (notaCreditoId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            id,
            detalle_factura_id AS "detalleFacturaId",
            descripcion,
            cantidad,
            precio_unitario AS "precioUnitario",
            descuento,
            subtotal_neto AS subtotal

        FROM public.detalles_nota_credito

        WHERE nota_credito_id = $1

        ORDER BY id
        `,
        [notaCreditoId]
    );

    return resultado.rows;
};

export const listarImpuestosNotaCredito = async (notaCreditoId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            i.id,
            i.detalle_nota_credito_id AS "detalleNotaCreditoId",
            i.impuesto_id AS "impuestoId",
            i.codigo,
            i.codigo_porcentaje AS "codigoPorcentaje",
            i.tarifa,
            i.base_imponible AS "baseImponible",
            i.valor

        FROM public.detalles_nota_credito_impuestos AS i

        JOIN public.detalles_nota_credito AS d
            ON d.id = i.detalle_nota_credito_id

        WHERE d.nota_credito_id = $1

        ORDER BY d.id, i.id
        `,
        [notaCreditoId]
    );

    return resultado.rows;
};

export const buscarSerieNotaCredito = async (puntoEmisionId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            e.codigo AS establecimiento,
            p.codigo AS "puntoEmision"

        FROM public.puntos_emision AS p

        JOIN public.establecimientos AS e
            ON e.id = p.establecimiento_id

        WHERE p.id = $1
          AND p.estado = TRUE
          AND e.estado = TRUE
        `,
        [puntoEmisionId]
    );

    return resultado.rows[0] ?? null;
};

export const registrarAuditoriaNotaCredito = async (usuarioId, notaCreditoId, accion, cliente) => {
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
            'NOTAS_CREDITO',
            $3,
            'EXITOSO'
        )
        `,
        [usuarioId, accion, notaCreditoId]
    );
};
