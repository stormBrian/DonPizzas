/* ============================================================
   Utilidades HTTP para las funciones /api
   Funcionan igual en Vercel, en "vercel dev" y en el servidor de
   prueba dev/servidor-local.js (solo usan Node puro).
   ============================================================ */
const crypto = require("crypto");

function enviar(res, estado, datos, cache = "no-store") {
  res.statusCode = estado;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cache);
  res.end(JSON.stringify(datos));
}

const error = (res, estado, mensaje, extra = {}) => enviar(res, estado, { ok: false, error: mensaje, ...extra });

function parametros(req) {
  if (req.query && typeof req.query === "object") return req.query;
  const u = new URL(req.url || "/", "http://local");
  return Object.fromEntries(u.searchParams.entries());
}

const LIMITE_CUERPO = 200 * 1024; // 200 KB es de sobra para un pedido o el catálogo

async function leerCuerpo(req) {
  // En Vercel, req.body ya viene leído (y lanza un error si el JSON está mal).
  let cuerpo;
  try { cuerpo = req.body; } catch { throw new SyntaxError("JSON inválido"); }
  if (cuerpo !== undefined && cuerpo !== null && cuerpo !== "") {
    if (typeof cuerpo === "object" && !Buffer.isBuffer(cuerpo)) return cuerpo;
    return JSON.parse(String(cuerpo));
  }
  const partes = [];
  let total = 0;
  for await (const p of req) {
    total += p.length;
    if (total > LIMITE_CUERPO) throw Object.assign(new Error("El envío es demasiado grande."), { estado: 413 });
    partes.push(p);
  }
  const texto = Buffer.concat(partes).toString("utf8");
  return texto ? JSON.parse(texto) : {};
}

// Compara en tiempo constante para no dar pistas sobre la contraseña.
function mismaClave(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/* Revisa la contraseña de administración (cabecera Authorization: Bearer ...).
   Devuelve true si puede seguir; si no, ya respondió el error. */
async function exigirAdmin(req, res) {
  const clave = process.env.ADMIN_PASSWORD;
  if (!clave) {
    error(res, 503, "Falta configurar ADMIN_PASSWORD en el servidor.", { codigo: "sin_clave" });
    return false;
  }
  const cabecera = String(req.headers.authorization || "");
  const enviada = cabecera.startsWith("Bearer ") ? cabecera.slice(7) : "";
  if (!enviada || !mismaClave(enviada, clave)) {
    await esperar(600); // frena los intentos a ciegas
    error(res, 401, "Contraseña incorrecta.", { codigo: "clave" });
    return false;
  }
  return true;
}

/* Envuelve un manejador: controla métodos permitidos y errores. */
function manejador(metodos, fn) {
  return async (req, res) => {
    const fnMetodo = metodos[req.method];
    if (!fnMetodo) {
      res.setHeader("Allow", Object.keys(metodos).join(", "));
      return error(res, 405, "Método no permitido.");
    }
    try {
      await fnMetodo(req, res);
    } catch (e) {
      if (e instanceof SyntaxError) return error(res, 400, "Los datos enviados no son JSON válido.");
      if (e.estado) return error(res, e.estado, e.message, e.extra || {});
      if (e.sinBD) return error(res, 503, e.message, { codigo: "sin_bd" });
      console.error("[api]", e);
      // Errores de conexión: el frontend usará data.js como respaldo.
      const conexion = ["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "28P01", "3D000", "42P01"].includes(e.code)
        || /timeout|connect/i.test(e.message || "");
      return error(res, 503, conexion ? "No se pudo conectar con la base de datos." : "Error interno del servidor.", { codigo: conexion ? "sin_bd" : "interno" });
    }
  };
}

const fallo = (estado, mensaje, extra) => Object.assign(new Error(mensaje), { estado, extra });

module.exports = { enviar, error, parametros, leerCuerpo, exigirAdmin, manejador, fallo };
