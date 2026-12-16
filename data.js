/* ============================================================
   DON PIZZAS · Configuración del negocio
   ------------------------------------------------------------
   Aquí está todo lo que cambia con el negocio: precios, tamaños,
   ingredientes, horarios, delivery y WhatsApp. No hace falta tocar
   app.js para modificar nada de esto.

   Todo lo que ves aquí se refleja en la página: al cambiar un
   precio, un ingrediente o un horario, la página lo toma sola.
   Para ocultar algo sin borrarlo, pon  activo: false.

   ETAPA 4: si la base de datos PostgreSQL está conectada, la web
   usa los datos de la base (los que editas en admin.html) y este
   archivo queda solo como RESPALDO por si la base no responde.
   Sin base de datos, lo que escribas aquí es lo que ven todos.
   ============================================================ */

const DON_PIZZAS = {

  /* ---------- Panel de administración ----------
     Contraseña inicial de admin.html. Cámbiala desde el panel
     (sección Seguridad) o aquí. Es una barrera simple: no
     reemplaza una seguridad real. */
  admin: {
    claveInicial: "donpizzas2026",
  },

  /* ---------- Datos generales ---------- */
  negocio: {
    nombre: "Don Pizzas",
    whatsapp: "51999999999",            // con código de país, sin + ni espacios
    moneda: "S/",
    zonaHoraria: "America/Lima",        // el horario se calcula con esta zona, sin importar dónde esté el cliente
    baseIncluye: "salsa de tomate y queso mozzarella",
    aceptaPedidosCerrado: true,         // true = se puede enviar un pedido aunque el local esté cerrado (la página avisa)
  },

  /* ---------- Horario de atención ----------
     Un día por línea, en el orden de JavaScript (0 = Domingo).
     "turnos" puede tener varios tramos; vacío = cerrado todo el día.
     Si "cierra" es menor o igual que "abre", cierra después de
     medianoche (por ejemplo 17:00 a 00:30). Formato 24 horas "HH:MM". */
  horarios: [
    { dia: "Domingo",   turnos: [{ abre: "16:00", cierra: "22:30" }] },
    { dia: "Lunes",     turnos: [] },
    { dia: "Martes",    turnos: [{ abre: "17:00", cierra: "23:00" }] },
    { dia: "Miércoles", turnos: [{ abre: "17:00", cierra: "23:00" }] },
    { dia: "Jueves",    turnos: [{ abre: "17:00", cierra: "23:00" }] },
    { dia: "Viernes",   turnos: [{ abre: "17:00", cierra: "00:30" }] },
    { dia: "Sábado",    turnos: [{ abre: "17:00", cierra: "00:30" }] },
  ],

  /* ---------- Entrega ---------- */
  delivery: {
    costo: 4.00,                        // costo fijo de delivery; el recojo en local es gratis
    nota: "Delivery en distritos cercanos al local.",
  },

  /* ---------- Tamaños de pizza ----------
     El precio base incluye salsa de tomate y queso mozzarella. */
  tamanos: [
    { id: "personal", nombre: "Personal", tajadas: 4, diametroCm: 22, precioBase: 18, ideal: "1 persona" },
    { id: "mediana",  nombre: "Mediana",  tajadas: 6, diametroCm: 30, precioBase: 30, ideal: "2 personas" },
    { id: "familiar", nombre: "Familiar", tajadas: 8, diametroCm: 36, precioBase: 42, ideal: "3 o 4 personas" },
  ],
  tamanoInicial: "mediana",

  /* ---------- Ingredientes extra ----------
     "precioTajada" es lo que suma ese ingrediente por cada tajada
     que lo lleve. Ponerlo en toda una pizza mediana de 6 tajadas
     cuesta 6 veces ese precio. */
  ingredientes: [
    { id: "pepperoni",   nombre: "Pepperoni",   precioTajada: 1.20, activo: true },
    { id: "jamon",       nombre: "Jamón",       precioTajada: 0.90, activo: true },
    { id: "champinones", nombre: "Champiñones", precioTajada: 0.80, activo: true },
    { id: "aceitunas",   nombre: "Aceitunas",   precioTajada: 0.60, activo: true },
    { id: "pimiento",    nombre: "Pimiento",    precioTajada: 0.60, activo: true },
    { id: "pina",        nombre: "Piña",        precioTajada: 0.70, activo: true },
    { id: "tocino",      nombre: "Tocino",      precioTajada: 1.20, activo: true },
    { id: "cebolla",     nombre: "Cebolla",     precioTajada: 0.40, activo: true },
    { id: "extra-queso", nombre: "Extra queso", precioTajada: 1.00, activo: true },
  ],

  /* ---------- Sabores clásicos ----------
     Cada sabor es una lista de ids de "ingredientes" y se cobra con
     los mismos precios por tajada (no tiene precio propio). */
  saboresClasicos: [
    { id: "americana",   nombre: "Americana",   descripcion: "Jamón, pepperoni y champiñones", ingredientes: ["jamon", "pepperoni", "champinones"], activo: true },
    { id: "hawaiana",    nombre: "Hawaiana",    descripcion: "Jamón y piña",                   ingredientes: ["jamon", "pina"],                     activo: true },
    { id: "pepperoni",   nombre: "Pepperoni",   descripcion: "Pepperoni",                      ingredientes: ["pepperoni"],                         activo: true },
    { id: "vegetariana", nombre: "Vegetariana", descripcion: "Champiñones, aceitunas, pimiento y cebolla", ingredientes: ["champinones", "aceitunas", "pimiento", "cebolla"], activo: true },
    { id: "carnivora",   nombre: "Carnívora",   descripcion: "Pepperoni, jamón y tocino",      ingredientes: ["pepperoni", "jamon", "tocino"],      activo: true },
  ],

  /* ---------- Extras y bebidas ----------
     Las categorías se muestran en el orden en que aparecen aquí. */
  extras: [
    { id: "pan-ajo",       categoria: "Acompañamientos", nombre: "Pan al ajo",             precio: 9.00,  activo: true },
    { id: "pan-ajo-queso", categoria: "Acompañamientos", nombre: "Pan al ajo con queso",   precio: 12.00, activo: true },
    { id: "gaseosa-500",   categoria: "Bebidas",         nombre: "Gaseosa 500 ml",         precio: 4.00,  activo: true },
    { id: "gaseosa-15",    categoria: "Bebidas",         nombre: "Gaseosa 1.5 L",          precio: 9.00,  activo: true },
    { id: "agua-625",      categoria: "Bebidas",         nombre: "Agua mineral 625 ml",    precio: 3.00,  activo: true },
    { id: "salsa-ajo",     categoria: "Salsas",          nombre: "Salsa de ajo",           precio: 2.00,  activo: true },
    { id: "salsa-aji",     categoria: "Salsas",          nombre: "Salsa de ají",           precio: 2.00,  activo: true },
    { id: "salsa-bbq",     categoria: "Salsas",          nombre: "Salsa BBQ",              precio: 2.50,  activo: true },
  ],

  /* ---------- Métodos de pago ----------
     "detalle" es el texto que ve el cliente al elegir ese método;
     {numero} y {titular} se reemplazan solos. */
  pagos: [
    { id: "yape-plin", nombre: "Yape / Plin", numero: "999 999 999", titular: "Don Pizzas",
      detalle: "Yapea o plinea al {numero} a nombre de {titular}. Después de enviar el pedido por WhatsApp, manda también la captura del pago." },
    { id: "efectivo",  nombre: "Efectivo", pideVuelto: true,
      detalle: "Si quieres, indica con cuánto pagas y calculamos tu vuelto." },
    { id: "tarjeta",   nombre: "Tarjeta (POS)",
      detalle: "Pagas con tarjeta en el POS al recibir o recoger tu pedido." },
  ],
};
