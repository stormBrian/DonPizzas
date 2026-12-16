/* ============================================================
   DON PIZZAS · Conexión con la base de datos (Etapa 4)
   ------------------------------------------------------------
   Habla con las funciones /api (que a su vez hablan con
   PostgreSQL). Aquí no hay contraseñas de la base de datos: esas
   viven solo en el servidor (variables de entorno).

   Al cargar la página pide el menú a /api/menu. Si responde,
   reemplaza los datos de data.js por los de la base. Si no
   responde (sin internet, sin base de datos o abriendo el archivo
   con doble clic), la web sigue funcionando con data.js.

   DP_API.listo es una promesa que se cumple siempre (con o sin
   base de datos); app.js y admin.js esperan a que se cumpla.
   ============================================================ */
const DP_API = (() => {
  "use strict";

  const D = DON_PIZZAS;
  const SECCIONES = ["negocio", "horarios", "delivery", "tamanos", "tamanoInicial", "ingredientes", "saboresClasicos", "extras", "pagos"];
  let modo = "local";            // "bd" cuando el menú vino de PostgreSQL
  let motivo = "";               // por qué se usa data.js
  const disponible = location.protocol === "http:" || location.protocol === "https:";

  class ErrorApi extends Error {
    constructor(mensaje, estado, datos = {}) {
      super(mensaje);
      this.estado = estado;          // 0 = no hubo respuesta
      this.codigo = datos.codigo || "";
      this.datos = datos;
    }
    get sinConexion() { return this.estado === 0 || this.estado === 404 || this.codigo === "sin_bd" || this.codigo === "sin_datos" || this.codigo === "sin_clave"; }
  }

  async function pedir(ruta, { metodo = "GET", cuerpo, clave, espera = 8000 } = {}) {
    if (!disponible) throw new ErrorApi("Abre la web desde un servidor (vercel dev o Vercel) para usar la base de datos.", 0, { codigo: "sin_bd" });
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), espera);
    const cabeceras = { Accept: "application/json" };
    if (cuerpo !== undefined) cabeceras["Content-Type"] = "application/json";
    if (clave) cabeceras.Authorization = `Bearer ${clave}`;
    let r;
    try {
      r = await fetch(ruta, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: control.signal, cache: "no-store" });
    } catch {
      throw new ErrorApi("No hay conexión con el servidor.", 0, { codigo: "sin_bd" });
    } finally {
      clearTimeout(reloj);
    }
    let datos = {};
    try { datos = await r.json(); } catch { /* respuesta sin JSON (por ejemplo, 404 de un sitio estático) */ }
    if (!r.ok || datos.ok === false) throw new ErrorApi(datos.error || `Error ${r.status}`, r.status, datos);
    return datos;
  }

  // Carga el menú de la base al abrir la página.
  const listo = (async () => {
    try {
      const { menu } = await pedir("api/menu", { espera: 4000 });
      SECCIONES.forEach((k) => { if (menu[k] !== undefined) D[k] = menu[k]; });
      modo = "bd";
    } catch (e) {
      motivo = e.message;
      if (disponible) console.info("[Don Pizzas] Usando data.js:", e.message);
    }
  })();

  return {
    listo,
    ErrorApi,
    modo: () => modo,
    motivo: () => motivo,
    pedir,

    /* Cliente */
    crearPedido: (pedido) => pedir("api/pedidos", { metodo: "POST", cuerpo: pedido, espera: 10000 }),
    estadoPedido: (codigo) => pedir(`api/pedidos?codigo=${encodeURIComponent(codigo)}`),

    /* Administración (la contraseña viaja en la cabecera, nunca en la URL) */
    adminPedidos: (clave, filtros = {}) => pedir(`api/admin/pedidos?${new URLSearchParams(filtros)}`, { clave }),
    adminEstado: (clave, codigo, estado) => pedir("api/admin/pedidos", { metodo: "PATCH", cuerpo: { codigo, estado }, clave }),
    adminCatalogo: (clave, config) => pedir("api/admin/catalogo", { metodo: "POST", cuerpo: config, clave, espera: 15000 }),
  };
})();
