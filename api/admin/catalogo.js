/* POST /api/admin/catalogo (pide ADMIN_PASSWORD)
   Guarda todo el catálogo que se edita en el panel: negocio,
   horarios, delivery, pagos, tamaños, ingredientes, sabores y extras.
   Se guarda todo junto en una transacción: o se guarda todo o nada. */
const { consulta, transaccion } = require("../_lib/db");
const { enviar, error, leerCuerpo, exigirAdmin, manejador } = require("../_lib/http");
const { leerMenu, validarConfig, guardarCatalogo } = require("../_lib/catalogo");

module.exports = manejador({
  POST: async (req, res) => {
    if (!(await exigirAdmin(req, res))) return;
    const c = await leerCuerpo(req);
    const errores = validarConfig(c);
    if (errores.length) return error(res, 400, errores[0], { errores });

    // Los sabores solo pueden usar ingredientes que existen.
    const ids = new Set(c.ingredientes.map((g) => g.id));
    c.saboresClasicos.forEach((s) => { s.ingredientes = [...new Set(s.ingredientes)].filter((id) => ids.has(id)); });
    const activos = c.tamanos.filter((t) => t.activo !== false);
    if (!activos.some((t) => t.id === c.tamanoInicial)) c.tamanoInicial = activos[0].id;

    await transaccion((cli) => guardarCatalogo(cli, c));
    const menu = await leerMenu({ query: consulta });
    enviar(res, 200, { ok: true, menu });
  },
});
