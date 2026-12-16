/* ============================================================
   Conexión a PostgreSQL (compartida por todas las funciones /api)
   ------------------------------------------------------------
   Lee DATABASE_URL. Si apunta a tu PC (localhost o 127.0.0.1) se
   conecta sin SSL; si apunta a la nube usa SSL. Así el mismo código
   sirve con "vercel dev" en tu PC y en producción en Vercel.

   Las carpetas que empiezan con "_" dentro de /api no se publican
   como rutas: este archivo no es un endpoint.
   ============================================================ */
const { Pool } = require("pg");

const LOCALES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function opcionesSSL(url) {
  let host = "";
  let modo = "";
  try {
    const u = new URL(url);
    host = u.hostname;
    modo = u.searchParams.get("sslmode") || "";
  } catch { /* URL rara: que pg la interprete */ }
  if (LOCALES.has(host) || modo === "disable") return false;
  return { rejectUnauthorized: false };
}

// Se guarda en "global" para reutilizar el pool entre invocaciones
// (y para que vercel dev no abra conexiones nuevas en cada recarga).
function pool() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    const e = new Error("Falta la variable DATABASE_URL.");
    e.sinBD = true;
    throw e;
  }
  if (!global.__dpPool || global.__dpPoolUrl !== url) {
    // Se quita "sslmode" de la URL porque pg le daría prioridad sobre "ssl".
    let limpia = url;
    try {
      const u = new URL(url);
      u.searchParams.delete("sslmode");
      limpia = u.toString();
    } catch { /* se usa tal cual */ }
    global.__dpPool = new Pool({
      connectionString: limpia,
      ssl: opcionesSSL(url),
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
    });
    global.__dpPool.on("error", () => { /* conexión inactiva caída: el pool abre otra */ });
    global.__dpPoolUrl = url;
  }
  return global.__dpPool;
}

const consulta = (texto, valores) => pool().query(texto, valores);

// Ejecuta fn(cliente) dentro de una transacción.
async function transaccion(fn) {
  const cliente = await pool().connect();
  try {
    await cliente.query("BEGIN");
    const r = await fn(cliente);
    await cliente.query("COMMIT");
    return r;
  } catch (e) {
    await cliente.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}

module.exports = { consulta, transaccion, opcionesSSL };
