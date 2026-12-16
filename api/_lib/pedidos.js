/* ============================================================
   Pedidos: validar lo que manda el navegador y recalcular el
   precio con los datos de la base (el navegador nunca decide
   cuánto se cobra).
   ============================================================ */
const { fallo } = require("./http");

const ESTADOS = ["recibido", "preparando", "en_camino", "entregado", "cancelado"];
const CODIGO = /^DP-(\d{1,9})$/i;
const MAX_CANTIDAD = 20;
const MAX_ITEMS = 30;

const cent = (v) => Math.round(Number(v) * 100);
const soles = (c) => Number((c / 100).toFixed(2));
const txt = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

// [1,2,3,6] -> "1-3, 6"
function rangos(nums) {
  const partes = [];
  let ini = nums[0], prev = nums[0];
  for (const n of [...nums.slice(1), null]) {
    if (n === prev + 1) { prev = n; continue; }
    partes.push(ini === prev ? `${ini}` : `${ini}-${prev}`);
    ini = prev = n;
  }
  return partes.join(", ");
}

function grupos(tajadasDetalle) {
  const mapa = new Map();
  tajadasDetalle.forEach((t) => {
    const clave = t.ingredientes.join("|");
    if (!mapa.has(clave)) mapa.set(clave, { nombres: t.ingredientes, tajadas: [] });
    mapa.get(clave).tajadas.push(t.numero);
  });
  const total = tajadasDetalle.length;
  return [...mapa.values()].map((g) => ({
    donde: g.tajadas.length === total ? "Toda la pizza" : `${g.tajadas.length === 1 ? "Tajada" : "Tajadas"} ${rangos(g.tajadas)}`,
    que: g.nombres.length ? g.nombres.join(", ") : "Solo queso",
  }));
}

/* Recibe el cuerpo del POST y el menú de la base. Devuelve la fila
   lista para insertar, o lanza un error 400/409 con el motivo. */
function prepararPedido(b, menu) {
  if (!b || typeof b !== "object") throw fallo(400, "Pedido vacío.");
  const cliente = b.cliente || {};
  const entrega = b.entrega || {};
  const pagoIn = b.pago || {};
  const errores = [];

  const nombre = txt(cliente.nombre, 80);
  const telefono = txt(cliente.telefono, 30);
  const digitos = telefono.replace(/\D/g, "");
  if (nombre.length < 2) errores.push("Escribe tu nombre.");
  if (/[^\d\s()+-]/.test(telefono) || digitos.length < 7 || digitos.length > 15) errores.push("Escribe un teléfono válido.");

  const tipo = entrega.tipo === "delivery" ? "delivery" : entrega.tipo === "recojo" ? "recojo" : null;
  if (!tipo) errores.push("Elige recojo o delivery.");
  const direccion = tipo === "delivery" ? txt(entrega.direccion, 200) : "";
  const referencia = tipo === "delivery" ? txt(entrega.referencia, 200) : "";
  if (tipo === "delivery" && direccion.length < 5) errores.push("Escribe la dirección de entrega.");

  const pago = (menu.pagos || []).find((p) => p.id === pagoIn.id);
  if (!pago) errores.push("Elige un método de pago válido.");
  const notas = txt(b.notas, 500);

  // ---- Pizzas ----
  const tamanos = new Map(menu.tamanos.filter((t) => t.activo !== false).map((t) => [t.id, t]));
  const ingActivos = menu.ingredientes.filter((g) => g.activo !== false);
  const ingMapa = new Map(ingActivos.map((g) => [g.id, g]));
  if (!Array.isArray(b.items) || b.items.length < 1) errores.push("El pedido no tiene pizzas.");
  else if (b.items.length > MAX_ITEMS) errores.push("Demasiadas pizzas distintas en un pedido.");
  if (errores.length) throw fallo(400, errores[0], { errores });

  let subtotalPizzas = 0;
  const items = b.items.map((it, i) => {
    const tam = tamanos.get(it && it.tamanoId);
    if (!tam) throw fallo(409, `La pizza ${i + 1} tiene un tamaño que ya no está disponible. Recarga la página.`, { codigo: "catalogo" });
    if (!entero(it.cantidad, 1, MAX_CANTIDAD)) throw fallo(400, `Cantidad inválida en la pizza ${i + 1}.`);
    if (!Array.isArray(it.tajadas) || it.tajadas.length !== tam.tajadas) throw fallo(400, `La pizza ${i + 1} no tiene ${tam.tajadas} tajadas.`);
    let precio = cent(tam.precioBase);
    const tajadasDetalle = it.tajadas.map((ids, n) => {
      if (!Array.isArray(ids)) throw fallo(400, `Tajada inválida en la pizza ${i + 1}.`);
      const set = new Set(ids);
      for (const id of set) if (!ingMapa.has(id)) throw fallo(409, "Un ingrediente de tu pedido ya no está disponible. Recarga la página.", { codigo: "catalogo" });
      const elegidos = ingActivos.filter((g) => set.has(g.id)); // en el orden del menú
      precio += elegidos.reduce((s, g) => s + cent(g.precioTajada), 0);
      return { numero: n + 1, ids: elegidos.map((g) => g.id), ingredientes: elegidos.map((g) => g.nombre) };
    });
    subtotalPizzas += precio * it.cantidad;
    return {
      tamanoId: tam.id, tamano: tam.nombre, tajadas: tam.tajadas, cantidad: it.cantidad,
      precioUnitario: soles(precio), subtotal: soles(precio * it.cantidad),
      grupos: grupos(tajadasDetalle), tajadasDetalle,
    };
  });

  // ---- Extras ----
  const extrasMapa = new Map(menu.extras.filter((x) => x.activo !== false).map((x) => [x.id, x]));
  const extrasIn = Array.isArray(b.extras) ? b.extras : [];
  if (extrasIn.length > 100) throw fallo(400, "Demasiados extras.");
  let subtotalExtras = 0;
  const extras = extrasIn.map((x) => {
    const e = extrasMapa.get(x && x.id);
    if (!e) throw fallo(409, "Un extra de tu pedido ya no está disponible. Recarga la página.", { codigo: "catalogo" });
    if (!entero(x.cantidad, 1, MAX_CANTIDAD)) throw fallo(400, `Cantidad inválida en ${e.nombre}.`);
    subtotalExtras += cent(e.precio) * x.cantidad;
    return { id: e.id, nombre: e.nombre, cantidad: x.cantidad, precio: soles(cent(e.precio)), subtotal: soles(cent(e.precio) * x.cantidad) };
  });

  const costoDelivery = tipo === "delivery" ? cent((menu.delivery || {}).costo || 0) : 0;
  const total = subtotalPizzas + subtotalExtras + costoDelivery;

  // Si el navegador tenía otros precios (por ejemplo, porque usó data.js), se avisa.
  if (b.totalEsperado !== undefined && Math.round(Number(b.totalEsperado)) !== total) {
    throw fallo(409, "Los precios cambiaron mientras armabas tu pedido. Recarga la página para ver el total actualizado.", { codigo: "precios", total: soles(total) });
  }

  let pagaCon = null;
  if (pago && pago.pideVuelto && pagoIn.pagaCon !== null && pagoIn.pagaCon !== undefined) {
    const c = Math.round(Number(pagoIn.pagaCon));
    if (!Number.isFinite(c) || c < total || c > 10000000) throw fallo(400, "El monto con el que pagas no alcanza para el total.");
    pagaCon = soles(c);
  }

  return {
    cliente_nombre: nombre, cliente_telefono: telefono, tipo_entrega: tipo,
    direccion: direccion || null, referencia: referencia || null,
    metodo_pago: pago.id, metodo_pago_nombre: pago.nombre, paga_con: pagaCon, notas: notas || null,
    items, extras, subtotal_pizzas: soles(subtotalPizzas), subtotal_extras: soles(subtotalExtras),
    costo_delivery: soles(costoDelivery), total: soles(total),
    mensaje: txt(b.mensaje, 8000) || null,
  };
}

// Fila de la base -> objeto para el panel y la cocina.
function filaAPedido(r) {
  const n = (v) => (v === null || v === undefined ? null : Number(v));
  return {
    id: Number(r.id), codigo: r.codigo, creadoEn: r.creado_en, actualizadoEn: r.actualizado_en, estado: r.estado,
    cliente: { nombre: r.cliente_nombre, telefono: r.cliente_telefono },
    entrega: { tipo: r.tipo_entrega, direccion: r.direccion, referencia: r.referencia },
    pago: { id: r.metodo_pago, nombre: r.metodo_pago_nombre, pagaCon: n(r.paga_con) },
    notas: r.notas, items: r.items, extras: r.extras,
    subtotalPizzas: n(r.subtotal_pizzas), subtotalExtras: n(r.subtotal_extras), costoDelivery: n(r.costo_delivery), total: n(r.total),
    mensaje: r.mensaje,
  };
}

module.exports = { prepararPedido, filaAPedido, ESTADOS, CODIGO };
