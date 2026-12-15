/* ============================================================
   DON PIZZAS · Almacén (Etapa 3)
   ------------------------------------------------------------
   Guarda en el navegador (localStorage):
     - los cambios hechos desde el panel de administración,
     - el historial de pedidos,
     - la contraseña del panel.

   Se carga después de data.js: si hay cambios guardados, reemplaza
   los valores de DON_PIZZAS antes de que app.js los use.

   OJO: localStorage vive solo en el navegador donde se guardó.
   Los cambios hechos en el panel se ven en ese mismo navegador;
   para que lleguen a todos los clientes, copia la configuración
   (Panel > Copia de seguridad) y pégala en data.js.
   ============================================================ */
const DP_ALMACEN = (() => {
  "use strict";

  const D = DON_PIZZAS;
  const K_CONFIG = "donpizzas.config.v1";
  const K_PEDIDOS = "donpizzas.pedidos.v1";
  const K_CLAVE = "donpizzas.clave.v1";
  const K_SESION = "donpizzas.sesion.v1";
  const MAX_PEDIDOS = 300;
  const SECCIONES = ["negocio", "horarios", "delivery", "tamanos", "tamanoInicial", "ingredientes", "saboresClasicos", "extras", "pagos"];

  const copiar = (x) => JSON.parse(JSON.stringify(x));
  const porDefecto = copiar(D);               // lo que dice data.js, antes de aplicar cambios

  /* ---------- localStorage seguro ---------- */
  function leer(clave, almacen = "local") {
    try {
      const texto = (almacen === "local" ? localStorage : sessionStorage).getItem(clave);
      return texto === null ? null : JSON.parse(texto);
    } catch { return null; }
  }
  function escribir(clave, valor, almacen = "local") {
    try {
      (almacen === "local" ? localStorage : sessionStorage).setItem(clave, JSON.stringify(valor));
      return true;
    } catch { return false; }
  }
  function borrar(clave, almacen = "local") {
    try { (almacen === "local" ? localStorage : sessionStorage).removeItem(clave); } catch { /* sin acceso */ }
  }

  /* ---------- Validación de la configuración ---------- */
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  const texto = (v) => typeof v === "string" && v.trim() !== "";
  const numero = (v) => typeof v === "number" && Number.isFinite(v);

  function validarConfig(c) {
    const e = [];
    if (!c || typeof c !== "object") return ["La configuración está vacía o dañada."];
    const lista = (nombre, items, reglas) => {
      if (!Array.isArray(items)) { e.push(`${nombre}: debe ser una lista.`); return false; }
      const vistos = new Set();
      items.forEach((it, i) => {
        if (!it || typeof it !== "object") { e.push(`${nombre} ${i + 1}: dato inválido.`); return; }
        if (!/^[a-z0-9-]+$/.test(String(it.id || ""))) e.push(`${nombre} ${i + 1}: el identificador solo puede tener letras minúsculas, números y guiones.`);
        else if (vistos.has(it.id)) e.push(`${nombre}: «${it.nombre || it.id}» está repetido.`);
        vistos.add(it.id);
        reglas(it, it.nombre || `n.º ${i + 1}`);
      });
      return true;
    };

    const n = c.negocio;
    if (!n || typeof n !== "object") e.push("Negocio: faltan los datos generales.");
    else {
      if (!texto(n.nombre)) e.push("Negocio: escribe el nombre.");
      if (!/^\d{8,15}$/.test(String(n.whatsapp || ""))) e.push("WhatsApp: usa solo números con código de país, por ejemplo 51987654321.");
      if (!texto(n.moneda)) e.push("Negocio: falta el símbolo de moneda.");
      if (!texto(n.zonaHoraria)) e.push("Negocio: falta la zona horaria.");
    }

    if (!Array.isArray(c.horarios) || c.horarios.length !== 7) e.push("Horarios: deben ser 7 días.");
    else c.horarios.forEach((h) => {
      if (!h || !Array.isArray(h.turnos)) { e.push("Horarios: dato inválido."); return; }
      h.turnos.forEach((t) => {
        if (!HORA.test(t.abre || "") || !HORA.test(t.cierra || "")) e.push(`Horario del ${h.dia}: usa horas válidas (por ejemplo 17:00).`);
        else if (t.abre === t.cierra) e.push(`Horario del ${h.dia}: la hora de abrir y cerrar no pueden ser iguales.`);
      });
    });

    if (!c.delivery || !numero(c.delivery.costo) || c.delivery.costo < 0) e.push("Delivery: el costo debe ser un número desde 0.");

    if (lista("Tamaño", c.tamanos, (t, nom) => {
      if (!texto(t.nombre)) e.push(`Tamaño ${nom}: escribe el nombre.`);
      if (!Number.isInteger(t.tajadas) || t.tajadas < 2 || t.tajadas > 16) e.push(`Tamaño ${nom}: las tajadas deben ser un número entero de 2 a 16.`);
      if (!numero(t.diametroCm) || t.diametroCm < 10 || t.diametroCm > 80) e.push(`Tamaño ${nom}: el diámetro debe estar entre 10 y 80 cm.`);
      if (!numero(t.precioBase) || t.precioBase < 0) e.push(`Tamaño ${nom}: el precio base debe ser un número desde 0.`);
    }) && !c.tamanos.some((t) => t.activo !== false)) e.push("Tamaños: deja al menos uno activo.");

    lista("Ingrediente", c.ingredientes, (g, nom) => {
      if (!texto(g.nombre)) e.push(`Ingrediente ${nom}: escribe el nombre.`);
      if (!numero(g.precioTajada) || g.precioTajada < 0) e.push(`Ingrediente ${nom}: el precio por tajada debe ser un número desde 0.`);
    });
    lista("Sabor", c.saboresClasicos, (s, nom) => {
      if (!texto(s.nombre)) e.push(`Sabor ${nom}: escribe el nombre.`);
      if (!Array.isArray(s.ingredientes)) e.push(`Sabor ${nom}: faltan los ingredientes.`);
    });
    lista("Extra", c.extras, (x, nom) => {
      if (!texto(x.nombre)) e.push(`Extra ${nom}: escribe el nombre.`);
      if (!texto(x.categoria)) e.push(`Extra ${nom}: escribe la categoría.`);
      if (!numero(x.precio) || x.precio < 0) e.push(`Extra ${nom}: el precio debe ser un número desde 0.`);
    });
    lista("Pago", c.pagos, (p, nom) => { if (!texto(p.nombre)) e.push(`Pago ${nom}: falta el nombre.`); });
    return e;
  }

  /* ---------- Aplicar los cambios guardados ---------- */
  let errorConfig = "";
  let personalizada = false;
  (function aplicar() {
    const guardada = leer(K_CONFIG);
    if (!guardada) return;
    const problemas = validarConfig(guardada);
    if (problemas.length) { errorConfig = problemas[0]; return; }   // si está dañada, se usa data.js
    SECCIONES.forEach((clave) => { if (guardada[clave] !== undefined) D[clave] = guardada[clave]; });
    personalizada = true;
  })();

  /* ---------- Contraseña (barrera simple, no seguridad real) ---------- */
  // Mezcla de texto a número hexadecimal. No es cifrado fuerte: solo evita
  // guardar la contraseña a la vista en el navegador.
  function huella(txt) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    const s = "donpizzas|" + txt;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  const claveInicial = () => String((D.admin && D.admin.claveInicial) || porDefecto.admin?.claveInicial || "donpizzas2026");

  return {
    porDefecto: () => copiar(porDefecto),
    configActual: () => copiar(Object.fromEntries(SECCIONES.map((k) => [k, D[k]]))),
    validarConfig,
    errorConfig: () => errorConfig,
    personalizada: () => personalizada,

    guardarConfig(config) {
      const problemas = validarConfig(config);
      if (problemas.length) return { ok: false, errores: problemas };
      const limpia = Object.fromEntries(SECCIONES.map((k) => [k, config[k]]));
      if (!escribir(K_CONFIG, limpia)) return { ok: false, errores: ["No se pudo guardar: el navegador bloquea el almacenamiento (¿modo privado?)."] };
      return { ok: true, errores: [] };
    },
    restaurar() { borrar(K_CONFIG); },

    /* Pedidos */
    pedidos: () => { const p = leer(K_PEDIDOS); return Array.isArray(p) ? p : []; },
    guardarPedido(pedido) {
      const lista = this.pedidos().filter((p) => p.numero !== pedido.numero);
      lista.unshift({ atendido: false, ...pedido });
      return escribir(K_PEDIDOS, lista.slice(0, MAX_PEDIDOS));
    },
    marcarAtendido(num, valor) {
      escribir(K_PEDIDOS, this.pedidos().map((p) => (p.numero === num ? { ...p, atendido: !!valor } : p)));
    },
    borrarPedido(num) { escribir(K_PEDIDOS, this.pedidos().filter((p) => p.numero !== num)); },
    vaciarPedidos() { borrar(K_PEDIDOS); },

    /* Acceso */
    claveCorrecta(intento) {
      const propia = leer(K_CLAVE);
      return propia ? huella(intento) === propia : intento === claveInicial();
    },
    cambiarClave(nueva) { return escribir(K_CLAVE, huella(nueva)); },
    usaClaveInicial: () => !leer(K_CLAVE),
    iniciarSesion: () => escribir(K_SESION, 1, "sesion"),
    cerrarSesion: () => borrar(K_SESION, "sesion"),
    sesionActiva: () => leer(K_SESION, "sesion") === 1,
  };
})();
