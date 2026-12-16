/* ============================================================
   Catálogo: leer el menú desde PostgreSQL con la misma forma que
   DON_PIZZAS en data.js, validarlo y guardarlo.
   ============================================================ */
const num = (v) => (v === null || v === undefined ? v : Number(v));

const SECCIONES_CONFIG = { negocio: "negocio", horarios: "horarios", delivery: "delivery", pagos: "pagos", tamanoInicial: "tamano_inicial" };

async function leerMenu(db) {
  const [config, tamanos, ingredientes, sabores, extras] = await Promise.all([
    db.query("SELECT clave, valor FROM configuracion"),
    db.query("SELECT * FROM tamanos ORDER BY orden, nombre"),
    db.query("SELECT * FROM ingredientes ORDER BY orden, nombre"),
    db.query("SELECT * FROM sabores_clasicos ORDER BY orden, nombre"),
    db.query("SELECT * FROM extras ORDER BY orden, nombre"),
  ]);
  const c = Object.fromEntries(config.rows.map((r) => [r.clave, r.valor]));
  const menu = {
    tamanos: tamanos.rows.map((t) => ({
      id: t.id, nombre: t.nombre, tajadas: t.tajadas, diametroCm: num(t.diametro_cm),
      precioBase: num(t.precio_base), ideal: t.ideal, activo: t.activo,
    })),
    ingredientes: ingredientes.rows.map((g) => ({ id: g.id, nombre: g.nombre, precioTajada: num(g.precio_tajada), activo: g.activo })),
    saboresClasicos: sabores.rows.map((s) => ({ id: s.id, nombre: s.nombre, descripcion: s.descripcion, ingredientes: s.ingredientes, activo: s.activo })),
    extras: extras.rows.map((x) => ({ id: x.id, categoria: x.categoria, nombre: x.nombre, precio: num(x.precio), activo: x.activo })),
  };
  for (const [clave, fila] of Object.entries(SECCIONES_CONFIG)) if (c[fila] !== undefined) menu[clave] = c[fila];
  return menu;
}

/* ---------- Validación (la misma regla que usa el panel) ---------- */
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const texto = (v) => typeof v === "string" && v.trim() !== "";
const numero = (v) => typeof v === "number" && Number.isFinite(v);

function validarConfig(c) {
  const e = [];
  if (!c || typeof c !== "object") return ["La configuración está vacía o dañada."];
  const lista = (nombre, items, reglas) => {
    if (!Array.isArray(items)) { e.push(`${nombre}: debe ser una lista.`); return false; }
    if (items.length > 200) { e.push(`${nombre}: demasiados elementos.`); return false; }
    const vistos = new Set();
    items.forEach((it, i) => {
      if (!it || typeof it !== "object") { e.push(`${nombre} ${i + 1}: dato inválido.`); return; }
      if (!/^[a-z0-9-]{1,60}$/.test(String(it.id || ""))) e.push(`${nombre} ${i + 1}: el identificador solo puede tener letras minúsculas, números y guiones.`);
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
      if (!t || !HORA.test(t.abre || "") || !HORA.test(t.cierra || "")) e.push(`Horario del ${h.dia}: usa horas válidas (por ejemplo 17:00).`);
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
    if (!Array.isArray(s.ingredientes) || !s.ingredientes.every((x) => typeof x === "string")) e.push(`Sabor ${nom}: faltan los ingredientes.`);
  });
  lista("Extra", c.extras, (x, nom) => {
    if (!texto(x.nombre)) e.push(`Extra ${nom}: escribe el nombre.`);
    if (!texto(x.categoria)) e.push(`Extra ${nom}: escribe la categoría.`);
    if (!numero(x.precio) || x.precio < 0) e.push(`Extra ${nom}: el precio debe ser un número desde 0.`);
  });
  lista("Pago", c.pagos, (p, nom) => { if (!texto(p.nombre)) e.push(`Pago ${nom}: falta el nombre.`); });
  if (c.tamanoInicial !== undefined && typeof c.tamanoInicial !== "string") e.push("Tamaño inicial: dato inválido.");
  return e;
}

/* ---------- Guardar todo el catálogo en una transacción ---------- */
async function reemplazarTabla(cli, tabla, columnas, filas) {
  const ids = filas.map((f) => f.id);
  await cli.query(`DELETE FROM ${tabla} WHERE NOT (id = ANY($1::text[]))`, [ids]);
  const cols = columnas.join(", ");
  const marcas = columnas.map((_, i) => `$${i + 1}`).join(", ");
  const actualizar = columnas.filter((c) => c !== "id").map((c) => `${c} = EXCLUDED.${c}`).join(", ");
  for (const f of filas) {
    await cli.query(`INSERT INTO ${tabla} (${cols}) VALUES (${marcas}) ON CONFLICT (id) DO UPDATE SET ${actualizar}`, columnas.map((c) => f[c]));
  }
}

async function guardarCatalogo(cli, c) {
  for (const [clave, fila] of Object.entries(SECCIONES_CONFIG)) {
    if (c[clave] === undefined) continue;
    await cli.query(
      "INSERT INTO configuracion (clave, valor, actualizado_en) VALUES ($1, $2::jsonb, now()) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now()",
      [fila, JSON.stringify(c[clave])],
    );
  }
  await reemplazarTabla(cli, "tamanos", ["id", "nombre", "tajadas", "diametro_cm", "precio_base", "ideal", "activo", "orden"],
    c.tamanos.map((t, i) => ({ id: t.id, nombre: t.nombre.trim(), tajadas: t.tajadas, diametro_cm: t.diametroCm, precio_base: t.precioBase, ideal: String(t.ideal || ""), activo: t.activo !== false, orden: i + 1 })));
  await reemplazarTabla(cli, "ingredientes", ["id", "nombre", "precio_tajada", "activo", "orden"],
    c.ingredientes.map((g, i) => ({ id: g.id, nombre: g.nombre.trim(), precio_tajada: g.precioTajada, activo: g.activo !== false, orden: i + 1 })));
  await reemplazarTabla(cli, "sabores_clasicos", ["id", "nombre", "descripcion", "ingredientes", "activo", "orden"],
    c.saboresClasicos.map((s, i) => ({ id: s.id, nombre: s.nombre.trim(), descripcion: String(s.descripcion || ""), ingredientes: s.ingredientes, activo: s.activo !== false, orden: i + 1 })));
  await reemplazarTabla(cli, "extras", ["id", "categoria", "nombre", "precio", "activo", "orden"],
    c.extras.map((x, i) => ({ id: x.id, categoria: x.categoria.trim(), nombre: x.nombre.trim(), precio: x.precio, activo: x.activo !== false, orden: i + 1 })));
}

module.exports = { leerMenu, validarConfig, guardarCatalogo };
