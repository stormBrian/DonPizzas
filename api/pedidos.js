/* POST /api/pedidos             -> registra un pedido nuevo
   GET  /api/pedidos?codigo=DP-1001 -> estado del pedido (para el cliente)

   El GET es público, por eso solo devuelve el estado y datos que no
   identifican al cliente (ni nombre, ni teléfono, ni dirección). */
const { consulta } = require("./_lib/db");
const { enviar, error, parametros, leerCuerpo, manejador } = require("./_lib/http");
const { leerMenu } = require("./_lib/catalogo");
const { prepararPedido, CODIGO } = require("./_lib/pedidos");

const COLUMNAS = ["cliente_nombre", "cliente_telefono", "tipo_entrega", "direccion", "referencia", "metodo_pago", "metodo_pago_nombre",
  "paga_con", "notas", "items", "extras", "subtotal_pizzas", "subtotal_extras", "costo_delivery", "total", "mensaje"];
const JSONB = new Set(["items", "extras"]);

module.exports = manejador({
  POST: async (req, res) => {
    const cuerpo = await leerCuerpo(req);
    const menu = await leerMenu({ query: consulta });
    const fila = prepararPedido(cuerpo, menu);

    // El mensaje de WhatsApp trae {CODIGO}: se reemplaza por el código real.
    const marcas = COLUMNAS.map((c, i) => (JSONB.has(c) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(", ");
    const valores = COLUMNAS.map((c) => (JSONB.has(c) ? JSON.stringify(fila[c]) : fila[c]));
    const r = await consulta(
      `INSERT INTO pedidos (${COLUMNAS.join(", ")}) VALUES (${marcas}) RETURNING id, codigo, estado, total, creado_en`,
      valores,
    );
    const p = r.rows[0];
    let mensaje = null;
    if (fila.mensaje) {
      mensaje = fila.mensaje.split("{CODIGO}").join(p.codigo);
      await consulta("UPDATE pedidos SET mensaje = $1 WHERE id = $2", [mensaje, p.id]);
    }
    enviar(res, 201, { ok: true, codigo: p.codigo, estado: p.estado, total: Number(p.total), creadoEn: p.creado_en, mensaje });
  },

  GET: async (req, res) => {
    const codigo = String(parametros(req).codigo || "").trim().replace(/^#/, "").toUpperCase();
    const m = CODIGO.exec(codigo);
    if (!m) return error(res, 400, "Código de pedido inválido. Debe ser como DP-1001.");
    const r = await consulta(
      `SELECT codigo, estado, tipo_entrega, total, creado_en, actualizado_en,
              (SELECT COALESCE(SUM((i->>'cantidad')::int), 0) FROM jsonb_array_elements(items) i) AS pizzas
         FROM pedidos WHERE numero = $1`,
      [Number(m[1])],
    );
    if (!r.rows.length) return error(res, 404, "No encontramos ese pedido.");
    const p = r.rows[0];
    enviar(res, 200, {
      ok: true,
      pedido: { codigo: p.codigo, estado: p.estado, tipoEntrega: p.tipo_entrega, total: Number(p.total), pizzas: Number(p.pizzas), creadoEn: p.creado_en, actualizadoEn: p.actualizado_en },
    });
  },
});
