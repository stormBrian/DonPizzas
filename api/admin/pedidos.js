/* Rutas de administración (piden ADMIN_PASSWORD):
   GET   /api/admin/pedidos            -> últimos pedidos (?activos=1, ?estado=, ?limite=)
   PATCH /api/admin/pedidos            -> cambia el estado { codigo, estado } */
const { consulta } = require("../_lib/db");
const { enviar, error, parametros, leerCuerpo, exigirAdmin, manejador } = require("../_lib/http");
const { filaAPedido, ESTADOS, CODIGO } = require("../_lib/pedidos");

async function zonaHoraria() {
  const r = await consulta("SELECT valor->>'zonaHoraria' AS zona FROM configuracion WHERE clave = 'negocio'");
  return (r.rows[0] && r.rows[0].zona) || "America/Lima";
}

module.exports = manejador({
  GET: async (req, res) => {
    if (!(await exigirAdmin(req, res))) return;
    const q = parametros(req);
    const condiciones = [];
    const valores = [];
    if (q.activos === "1") condiciones.push("estado IN ('recibido', 'preparando', 'en_camino')");
    else if (q.estado) {
      if (!ESTADOS.includes(q.estado)) return error(res, 400, "Estado inválido.");
      valores.push(q.estado);
      condiciones.push(`estado = $${valores.length}`);
    }
    const limite = Math.min(Math.max(parseInt(q.limite, 10) || 100, 1), 500);
    const where = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";
    const zona = await zonaHoraria();
    const [lista, hoy] = await Promise.all([
      consulta(`SELECT * FROM pedidos ${where} ORDER BY creado_en DESC LIMIT ${limite}`, valores),
      consulta(
        `SELECT COUNT(*)::int AS cantidad, COALESCE(SUM(total), 0) AS total
           FROM pedidos
          WHERE estado <> 'cancelado'
            AND (creado_en AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date`,
        [zona],
      ),
    ]);
    enviar(res, 200, {
      ok: true,
      pedidos: lista.rows.map(filaAPedido),
      hoy: { cantidad: hoy.rows[0].cantidad, total: Number(hoy.rows[0].total) },
      ahora: new Date().toISOString(),
    });
  },

  PATCH: async (req, res) => {
    if (!(await exigirAdmin(req, res))) return;
    const b = await leerCuerpo(req);
    const m = CODIGO.exec(String(b.codigo || "").trim().toUpperCase());
    if (!m) return error(res, 400, "Código de pedido inválido.");
    if (!ESTADOS.includes(b.estado)) return error(res, 400, `Estado inválido. Usa: ${ESTADOS.join(", ")}.`);
    const r = await consulta(
      "UPDATE pedidos SET estado = $1, actualizado_en = now() WHERE numero = $2 RETURNING *",
      [b.estado, Number(m[1])],
    );
    if (!r.rows.length) return error(res, 404, "No existe ese pedido.");
    enviar(res, 200, { ok: true, pedido: filaAPedido(r.rows[0]) });
  },
});
