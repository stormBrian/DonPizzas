/* GET /api/menu
   Devuelve tamaños, ingredientes, sabores, extras y configuración
   desde PostgreSQL, con la misma forma que DON_PIZZAS en data.js.
   Si la base de datos no responde, el frontend usa data.js. */
const { consulta } = require("./_lib/db");
const { enviar, error, manejador } = require("./_lib/http");
const { leerMenu } = require("./_lib/catalogo");

module.exports = manejador({
  GET: async (req, res) => {
    const menu = await leerMenu({ query: consulta });
    if (!menu.tamanos.length || !menu.negocio) {
      return error(res, 503, "La base de datos está vacía. Ejecuta schema.sql en pgAdmin.", { codigo: "sin_datos" });
    }
    enviar(res, 200, { ok: true, fuente: "postgresql", menu });
  },
});
