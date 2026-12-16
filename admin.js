/* ============================================================
   DON PIZZAS · Panel de administración (Etapas 3 y 4)
   ------------------------------------------------------------
   Dos modos:
     - Con base de datos (Etapa 4): la contraseña es ADMIN_PASSWORD
       del servidor, los cambios se guardan en PostgreSQL y los
       pedidos vienen de la tabla pedidos. Todos los ven.
     - Sin base de datos (Etapa 3): todo se guarda en este
       navegador (localStorage), como antes.

   Secciones de este archivo:
     1. Utilidades
     2. Acceso (contraseña)
     3. Pestañas y estado de cambios
     4. Editores: negocio, horarios, tamaños, ingredientes,
        sabores y extras
     5. Pedidos
     6. Seguridad y copia de seguridad
     7. Eventos e inicio
   ============================================================ */
DP_API.listo.then(() => {
  "use strict";

  const A = DP_ALMACEN;
  const D = DON_PIZZAS;

  /* ============================================================
     1. UTILIDADES
     ============================================================ */
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const anunciar = (t) => { $("anuncio").textContent = ""; setTimeout(() => { $("anuncio").textContent = t; }, 50); };
  const dinero = (c) => `${D.negocio.moneda} ${(c / 100).toFixed(2)}`;
  const slug = (t) => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const valorNum = (v) => (Number.isFinite(v) ? v : "");

  function nuevoId(lista, base) {
    const raiz = slug(base) || "nuevo";
    let id = raiz, n = 2;
    while (lista.some((x) => x.id === id)) id = `${raiz}-${n++}`;
    return id;
  }

  /* Botones de borrar: la primera vez piden confirmar, la segunda borran. */
  const armados = new WeakMap();
  function confirmar(boton, textoConfirmar = "¿Seguro? Toca otra vez") {
    if (armados.has(boton)) { clearTimeout(armados.get(boton).t); armados.delete(boton); return true; }
    const original = boton.textContent;
    boton.textContent = textoConfirmar;
    boton.classList.add("adm-peligro-armado");
    const t = setTimeout(() => { boton.textContent = original; boton.classList.remove("adm-peligro-armado"); armados.delete(boton); }, 4000);
    armados.set(boton, { t });
    return false;
  }

  /* ============================================================
     2. ACCESO
     ============================================================ */
  let fallos = 0, bloqueadoHasta = 0;
  const K_CLAVE_BD = "donpizzas.claveapi.v1";
  const conBD = DP_API.modo() === "bd";      // el menú vino de PostgreSQL
  let modoBD = false;                         // sesión abierta contra la base de datos
  let claveBD = "";
  const leerSesion = (k) => { try { return sessionStorage.getItem(k) || ""; } catch { return ""; } };
  const guardarSesion = (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch { /* sin acceso */ } };

  function mostrarAcceso(error = "") {
    $("acceso").hidden = false;
    $("panel").hidden = true;
    $("salir").hidden = true;
    const e = $("acceso-error");
    e.hidden = !error;
    e.textContent = error;
  }

  async function intentarEntrar(e) {
    e.preventDefault();
    const ahora = Date.now();
    if (ahora < bloqueadoHasta) {
      mostrarAcceso(`Demasiados intentos. Espera ${Math.ceil((bloqueadoHasta - ahora) / 1000)} segundos.`);
      return;
    }
    const intento = $("clave").value;
    if (!intento) { mostrarAcceso("Escribe la contraseña."); return; }

    // 1) Con base de datos: el servidor revisa la contraseña (ADMIN_PASSWORD).
    if (conBD) {
      const boton = $("form-acceso").querySelector("button");
      boton.disabled = true;
      try {
        await DP_API.adminPedidos(intento, { limite: 1 });
        fallos = 0;
        modoBD = true;
        claveBD = intento;
        guardarSesion(K_CLAVE_BD, intento);
        $("clave").value = "";
        abrirPanel();
      } catch (err) {
        if (err.estado === 401) contarFallo(ahora);
        else mostrarAcceso(err.codigo === "sin_clave"
          ? "Falta configurar ADMIN_PASSWORD en el servidor (archivo .env o variables de Vercel)."
          : `No se pudo conectar con el servidor: ${err.message}`);
      } finally {
        boton.disabled = false;
      }
      return;
    }

    // 2) Sin base de datos: contraseña guardada en este navegador (Etapa 3).
    if (A.claveCorrecta(intento)) {
      fallos = 0;
      A.iniciarSesion();
      $("clave").value = "";
      abrirPanel();
    } else {
      contarFallo(ahora);
    }
  }

  function contarFallo(ahora) {
    fallos++;
    if (fallos >= 5) { bloqueadoHasta = ahora + 30000; fallos = 0; mostrarAcceso("Contraseña incorrecta. Espera 30 segundos para volver a intentar."); }
    else mostrarAcceso("Contraseña incorrecta. Revisa mayúsculas y números.");
    $("clave").focus();
  }

  // Si el servidor dice que la contraseña ya no vale (la cambiaron), se vuelve a pedir.
  function sesionVencida() {
    modoBD = false;
    claveBD = "";
    guardarSesion(K_CLAVE_BD, "");
    hayCambios = false;
    mostrarAcceso("Tu sesión venció o la contraseña cambió. Vuelve a entrar.");
  }

  function cerrarSesion() {
    if (hayCambios && !window.confirm("Tienes cambios sin guardar. ¿Salir de todos modos?")) return;
    hayCambios = false;
    A.cerrarSesion();
    modoBD = false;
    claveBD = "";
    guardarSesion(K_CLAVE_BD, "");
    clearInterval(relojPedidos);
    mostrarAcceso();
    $("clave").focus();
  }

  /* ============================================================
     3. PESTAÑAS Y ESTADO DE CAMBIOS
     ============================================================ */
  const PESTANAS = [
    { id: "pedidos", nombre: "Pedidos", dibujar: dibujarPedidos, conGuardar: false },
    { id: "negocio", nombre: "Negocio y delivery", dibujar: dibujarNegocio, conGuardar: true },
    { id: "horarios", nombre: "Horarios", dibujar: dibujarHorarios, conGuardar: true },
    { id: "tamanos", nombre: "Tamaños", dibujar: dibujarTamanos, conGuardar: true },
    { id: "ingredientes", nombre: "Ingredientes", dibujar: dibujarIngredientes, conGuardar: true },
    { id: "sabores", nombre: "Sabores", dibujar: dibujarSabores, conGuardar: true },
    { id: "extras", nombre: "Extras y bebidas", dibujar: dibujarExtras, conGuardar: true },
    { id: "seguridad", nombre: "Seguridad", dibujar: dibujarSeguridad, conGuardar: true },
  ];

  let cfg = null;          // copia de trabajo: aquí se edita, y se guarda con el botón
  let hayCambios = false;
  let pestana = "pedidos";

  function abrirPanel() {
    cfg = A.configActual();
    hayCambios = false;
    $("acceso").hidden = true;
    $("panel").hidden = false;
    $("salir").hidden = false;
    $("aviso-clave").hidden = modoBD || !A.usaClaveInicial();
    $("aviso-modo").hidden = false;
    $("aviso-modo").className = modoBD ? "adm-aviso adm-aviso-bd" : "adm-aviso";
    $("aviso-modo").textContent = modoBD
      ? "Conectado a la base de datos: lo que guardes aquí lo ven todos los clientes al momento."
      : `Sin base de datos (${DP_API.motivo() || "modo local"}). Los cambios se guardan solo en este navegador.`;
    const aviso = $("aviso-config");
    aviso.hidden = modoBD || !A.errorConfig();
    aviso.textContent = A.errorConfig() ? `Los cambios guardados en este navegador tenían un problema (${A.errorConfig()}) y se está usando data.js.` : "";
    dibujarTabs();
    irA(pestana);
    actualizarBarra();
  }

  function dibujarTabs() {
    $("tabs").innerHTML = PESTANAS.map((p) => `
      <button type="button" role="tab" id="tab-${p.id}" data-tab="${p.id}" aria-selected="${p.id === pestana}" aria-controls="contenido" tabindex="${p.id === pestana ? 0 : -1}">${p.nombre}</button>`).join("");
  }

  function irA(id) {
    pestana = id;
    const p = PESTANAS.find((x) => x.id === id);
    document.querySelectorAll("#tabs [role=tab]").forEach((b) => {
      const activa = b.dataset.tab === id;
      b.setAttribute("aria-selected", activa);
      b.tabIndex = activa ? 0 : -1;
    });
    $("contenido").setAttribute("aria-labelledby", `tab-${id}`);
    $("contenido").innerHTML = p.dibujar();
    clearInterval(relojPedidos);
    if (modoBD && id === "pedidos") {
      cargarPedidosBD();
      relojPedidos = setInterval(() => { if (!document.hidden) cargarPedidosBD(); }, 20000);
    }
    $("barra-guardar").hidden = !p.conGuardar;
    document.body.classList.toggle("adm-con-barra", p.conGuardar);
    $("guardar-errores").hidden = true;
  }

  function marcarCambios() {
    hayCambios = true;
    actualizarBarra();
  }

  function actualizarBarra() {
    $("guardar").disabled = !hayCambios;
    $("descartar").disabled = !hayCambios;
    $("guardar-estado").textContent = hayCambios
      ? "Tienes cambios sin guardar."
      : modoBD ? "Todo guardado en la base de datos."
      : A.personalizada() ? "Todo guardado en este navegador." : "No hay cambios por guardar.";
  }

  /* Antes de validar: arregla lo que se puede arreglar solo. */
  function normalizar() {
    cfg.negocio.whatsapp = String(cfg.negocio.whatsapp || "").replace(/\D/g, "");
    cfg.saboresClasicos.forEach((s) => {
      if (!String(s.descripcion || "").trim()) {
        const nombres = s.ingredientes.map((id) => (cfg.ingredientes.find((g) => g.id === id) || {}).nombre).filter(Boolean).map((n, i) => (i === 0 ? n : n.toLowerCase()));
        s.descripcion = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0] || "Solo queso";
      }
    });
    const activos = cfg.tamanos.filter((t) => t.activo !== false);
    if (activos.length && !activos.some((t) => t.id === cfg.tamanoInicial)) cfg.tamanoInicial = activos[0].id;
  }

  async function guardar() {
    normalizar();
    const lista = $("guardar-errores");
    let r;
    if (modoBD) {
      const errores = A.validarConfig(cfg);
      if (errores.length) r = { ok: false, errores };
      else {
        $("guardar").disabled = true;
        $("guardar-estado").textContent = "Guardando en la base de datos…";
        try {
          const resp = await DP_API.adminCatalogo(claveBD, cfg);
          Object.assign(D, resp.menu);           // la base de datos manda
          cfg = A.configActual();
          r = { ok: true };
        } catch (err) {
          if (err.estado === 401) return sesionVencida();
          r = { ok: false, errores: err.datos.errores || [err.message] };
          $("guardar").disabled = false;
        }
      }
    } else {
      r = A.guardarConfig(cfg);
    }
    if (!r.ok) {
      actualizarBarra();
      lista.innerHTML = r.errores.map((e) => `<li>${esc(e)}</li>`).join("");
      lista.hidden = false;
      anunciar("No se pudo guardar. Revisa los errores.");
      return;
    }
    lista.hidden = true;
    hayCambios = false;
    irA(pestana);                      // vuelve a dibujar con los datos ya arreglados
    $("guardar-estado").textContent = modoBD
      ? "Guardado en la base de datos. Los clientes ya ven estos datos."
      : "Guardado. La web de pedidos de este navegador ya usa estos datos.";
    $("guardar").disabled = true;
    $("descartar").disabled = true;
    anunciar("Cambios guardados.");
  }

  function descartar() {
    cfg = A.configActual();
    hayCambios = false;
    irA(pestana);
    actualizarBarra();
    anunciar("Cambios descartados.");
  }

  /* ============================================================
     4. EDITORES
     ============================================================ */

  // Campo de texto, número u hora enlazado a una ruta dentro de "cfg".
  function campo(etiqueta, ruta, valor, { tipo = "texto", ayuda = "", ancho = "" } = {}) {
    const html = tipo === "num" || tipo === "int"
      ? `type="number" inputmode="decimal" min="0" step="${tipo === "int" ? 1 : "0.01"}" value="${esc(valorNum(valor))}"`
      : tipo === "hora" ? `type="time" value="${esc(valor)}"`
      : `type="text" value="${esc(valor)}"`;
    return `<label class="adm-campo ${ancho}"><span>${etiqueta}</span><input ${html} data-ruta="${ruta}" data-tipo="${tipo}">${ayuda ? `<small>${ayuda}</small>` : ""}</label>`;
  }
  const interruptor = (etiqueta, ruta, activo) =>
    `<label class="adm-interruptor"><input type="checkbox" data-ruta="${ruta}" data-tipo="bool" ${activo ? "checked" : ""}><span>${etiqueta}</span></label>`;

  const botonesFila = (lista, i, total, nombre) => `
    <div class="adm-acciones">
      <button type="button" class="adm-mini" data-accion="subir" data-lista="${lista}" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="Subir ${esc(nombre)}">↑</button>
      <button type="button" class="adm-mini" data-accion="bajar" data-lista="${lista}" data-i="${i}" ${i === total - 1 ? "disabled" : ""} aria-label="Bajar ${esc(nombre)}">↓</button>
      <button type="button" class="adm-mini adm-peligro" data-accion="quitar" data-lista="${lista}" data-i="${i}" aria-label="Quitar ${esc(nombre)}">Quitar</button>
    </div>`;

  const titulo = (t, texto = "") => `<h2 class="adm-titulo">${t}</h2>${texto ? `<p class="adm-texto">${texto}</p>` : ""}`;

  /* ---------- Negocio y delivery ---------- */
  function dibujarNegocio() {
    const pagos = cfg.pagos.map((p, i) => (p.numero !== undefined ? `
      <fieldset class="adm-grupo">
        <legend>${esc(p.nombre)}</legend>
        <div class="adm-rejilla">
          ${campo("Número", `pagos.${i}.numero`, p.numero)}
          ${campo("A nombre de", `pagos.${i}.titular`, p.titular || "")}
        </div>
      </fieldset>` : "")).join("");
    return `
      ${titulo("Negocio y delivery")}
      <fieldset class="adm-grupo">
        <legend>Datos generales</legend>
        <div class="adm-rejilla">
          ${campo("Nombre del negocio", "negocio.nombre", cfg.negocio.nombre)}
          ${campo("WhatsApp de pedidos", "negocio.whatsapp", cfg.negocio.whatsapp, { ayuda: "Con código de país, sin + ni espacios. Ejemplo: 51987654321" })}
          ${campo("Qué incluye el precio base", "negocio.baseIncluye", cfg.negocio.baseIncluye)}
        </div>
        ${interruptor("Recibir pedidos aunque el local esté cerrado (la web avisa al cliente)", "negocio.aceptaPedidosCerrado", cfg.negocio.aceptaPedidosCerrado)}
      </fieldset>
      <fieldset class="adm-grupo">
        <legend>Delivery</legend>
        <div class="adm-rejilla">
          ${campo(`Costo del delivery (${esc(cfg.negocio.moneda)})`, "delivery.costo", cfg.delivery.costo, { tipo: "num", ayuda: "El recojo en local es gratis." })}
          ${campo("Nota para el cliente", "delivery.nota", cfg.delivery.nota || "")}
        </div>
      </fieldset>
      ${pagos}`;
  }

  /* ---------- Horarios ---------- */
  function dibujarHorarios() {
    const dias = cfg.horarios.map((h, i) => `
      <div class="adm-dia">
        <h3>${esc(h.dia)}</h3>
        <div class="adm-turnos">
          ${h.turnos.length ? h.turnos.map((t, j) => `
            <div class="adm-turno">
              ${campo("Abre", `horarios.${i}.turnos.${j}.abre`, t.abre, { tipo: "hora" })}
              ${campo("Cierra", `horarios.${i}.turnos.${j}.cierra`, t.cierra, { tipo: "hora" })}
              <button type="button" class="adm-mini adm-peligro" data-accion="quitar-turno" data-i="${i}" data-j="${j}" aria-label="Quitar turno ${j + 1} del ${esc(h.dia)}">Quitar</button>
            </div>`).join("") : `<p class="adm-cerrado">Cerrado todo el día</p>`}
        </div>
        <button type="button" class="adm-mini" data-accion="agregar-turno" data-i="${i}">${h.turnos.length ? "Agregar otro turno" : "Abrir este día"}</button>
      </div>`).join("");
    return `
      ${titulo("Horarios de atención", `Si un turno cierra después de medianoche, pon la hora de cierre de la madrugada (por ejemplo abre 17:00, cierra 00:30). Un día sin turnos aparece como cerrado. La hora que cuenta es la de ${esc(cfg.negocio.zonaHoraria)}.`)}
      <div class="adm-dias">${dias}</div>`;
  }

  /* ---------- Tamaños ---------- */
  function dibujarTamanos() {
    const activos = cfg.tamanos.filter((t) => t.activo !== false);
    const filas = cfg.tamanos.map((t, i) => `
      <article class="adm-fila ${t.activo === false ? "adm-apagada" : ""}">
        <div class="adm-rejilla">
          ${campo("Nombre", `tamanos.${i}.nombre`, t.nombre)}
          ${campo("Tajadas", `tamanos.${i}.tajadas`, t.tajadas, { tipo: "int", ayuda: "De 2 a 16" })}
          ${campo(`Precio base (${esc(cfg.negocio.moneda)})`, `tamanos.${i}.precioBase`, t.precioBase, { tipo: "num" })}
          ${campo("Diámetro (cm)", `tamanos.${i}.diametroCm`, t.diametroCm, { tipo: "int", ayuda: "Solo cambia el dibujo" })}
          ${campo("Ideal para", `tamanos.${i}.ideal`, t.ideal || "", { ayuda: "Ejemplo: 2 personas" })}
        </div>
        <div class="adm-pie-fila">
          ${interruptor("Visible para los clientes", `tamanos.${i}.activo`, t.activo !== false)}
          ${botonesFila("tamanos", i, cfg.tamanos.length, t.nombre)}
        </div>
      </article>`).join("");
    return `
      ${titulo("Tamaños de pizza", "El precio base incluye la salsa de tomate y el queso mozzarella. Deja al menos un tamaño visible.")}
      <div class="adm-lista">${filas}</div>
      <div class="adm-fondo-lista">
        <button type="button" class="boton boton-borde" data-accion="agregar" data-lista="tamanos">Agregar tamaño</button>
        <label class="adm-campo adm-inicial"><span>Tamaño que se muestra primero</span>
          <select data-ruta="tamanoInicial" data-tipo="texto">${activos.map((t) => `<option value="${esc(t.id)}" ${t.id === cfg.tamanoInicial ? "selected" : ""}>${esc(t.nombre)}</option>`).join("")}</select>
        </label>
      </div>`;
  }

  /* ---------- Ingredientes ---------- */
  function dibujarIngredientes() {
    const filas = cfg.ingredientes.map((g, i) => `
      <article class="adm-fila ${g.activo ? "" : "adm-apagada"}">
        <div class="adm-rejilla">
          ${campo("Nombre", `ingredientes.${i}.nombre`, g.nombre)}
          ${campo(`Precio por tajada (${esc(cfg.negocio.moneda)})`, `ingredientes.${i}.precioTajada`, g.precioTajada, { tipo: "num", ayuda: "Se suma por cada tajada que lo lleve" })}
        </div>
        <div class="adm-pie-fila">
          ${interruptor("Visible para los clientes", `ingredientes.${i}.activo`, g.activo)}
          ${botonesFila("ingredientes", i, cfg.ingredientes.length, g.nombre)}
        </div>
      </article>`).join("");
    return `
      ${titulo("Ingredientes extra", "Los ingredientes nuevos aparecen en la web con un dibujo genérico sobre la tajada. Si quitas uno, también se saca de los sabores que lo usaban.")}
      <div class="adm-lista">${filas || '<p class="adm-vacio">Todavía no hay ingredientes.</p>'}</div>
      <div class="adm-fondo-lista"><button type="button" class="boton boton-borde" data-accion="agregar" data-lista="ingredientes">Agregar ingrediente</button></div>`;
  }

  /* ---------- Sabores clásicos ---------- */
  function dibujarSabores() {
    const filas = cfg.saboresClasicos.map((s, i) => `
      <article class="adm-fila ${s.activo ? "" : "adm-apagada"}">
        <div class="adm-rejilla">
          ${campo("Nombre", `saboresClasicos.${i}.nombre`, s.nombre)}
          ${campo("Descripción", `saboresClasicos.${i}.descripcion`, s.descripcion || "", { ayuda: "Si la dejas vacía, se escribe sola con los ingredientes." })}
        </div>
        <fieldset class="adm-ings">
          <legend>Ingredientes del sabor</legend>
          ${cfg.ingredientes.length ? cfg.ingredientes.map((g) => `
            <label class="adm-check"><input type="checkbox" data-sabor="${i}" data-ing="${esc(g.id)}" ${s.ingredientes.includes(g.id) ? "checked" : ""}><span>${esc(g.nombre)}</span></label>`).join("") : "<span class='adm-vacio'>Primero agrega ingredientes.</span>"}
        </fieldset>
        <div class="adm-pie-fila">
          ${interruptor("Visible para los clientes", `saboresClasicos.${i}.activo`, s.activo)}
          ${botonesFila("saboresClasicos", i, cfg.saboresClasicos.length, s.nombre)}
        </div>
      </article>`).join("");
    return `
      ${titulo("Sabores clásicos", "Un sabor no tiene precio propio: se cobra con el precio por tajada de sus ingredientes.")}
      <div class="adm-lista">${filas || '<p class="adm-vacio">Todavía no hay sabores.</p>'}</div>
      <div class="adm-fondo-lista"><button type="button" class="boton boton-borde" data-accion="agregar" data-lista="saboresClasicos">Agregar sabor</button></div>`;
  }

  /* ---------- Extras y bebidas ---------- */
  function dibujarExtras() {
    const categorias = [...new Set(cfg.extras.map((x) => x.categoria).filter(Boolean))];
    const filas = cfg.extras.map((x, i) => `
      <article class="adm-fila ${x.activo ? "" : "adm-apagada"}">
        <div class="adm-rejilla">
          ${campo("Nombre", `extras.${i}.nombre`, x.nombre)}
          ${campo("Categoría", `extras.${i}.categoria`, x.categoria, { ayuda: "Agrupa los productos en la web" })}
          ${campo(`Precio (${esc(cfg.negocio.moneda)})`, `extras.${i}.precio`, x.precio, { tipo: "num" })}
        </div>
        <div class="adm-pie-fila">
          ${interruptor("Visible para los clientes", `extras.${i}.activo`, x.activo)}
          ${botonesFila("extras", i, cfg.extras.length, x.nombre)}
        </div>
      </article>`).join("");
    return `
      ${titulo("Extras y bebidas", `Categorías actuales: ${categorias.length ? categorias.map(esc).join(", ") : "ninguna"}. En la web salen en el orden en que aparecen aquí.`)}
      <div class="adm-lista">${filas || '<p class="adm-vacio">Todavía no hay extras.</p>'}</div>
      <div class="adm-fondo-lista"><button type="button" class="boton boton-borde" data-accion="agregar" data-lista="extras">Agregar extra o bebida</button></div>`;
  }

  /* ---------- Acciones de lista (agregar, quitar, subir, bajar) ---------- */
  const NUEVOS = {
    tamanos: (l) => ({ id: nuevoId(l, "nuevo tamano"), nombre: "Nuevo tamaño", tajadas: 6, diametroCm: 30, precioBase: 30, ideal: "", activo: true }),
    ingredientes: (l) => ({ id: nuevoId(l, "nuevo ingrediente"), nombre: "Nuevo ingrediente", precioTajada: 0.5, activo: true }),
    saboresClasicos: (l) => ({ id: nuevoId(l, "nuevo sabor"), nombre: "Nuevo sabor", descripcion: "", ingredientes: [], activo: true }),
    extras: (l) => ({ id: nuevoId(l, "nuevo extra"), categoria: (l[l.length - 1] || {}).categoria || "Bebidas", nombre: "Nuevo extra", precio: 1, activo: true }),
  };

  function accionDeLista(boton) {
    const { accion, lista } = boton.dataset;
    const i = Number(boton.dataset.i);
    const arr = cfg[lista];

    if (accion === "agregar") {
      arr.push(NUEVOS[lista](arr));
      marcarCambios(); irA(pestana);
      const campos = document.querySelectorAll(".adm-fila");
      const ultimo = campos[campos.length - 1];
      if (ultimo) { ultimo.querySelector("input").focus(); ultimo.querySelector("input").select(); }
      anunciar("Elemento agregado al final de la lista.");
      return;
    }
    if (accion === "quitar") {
      if (!confirmar(boton)) return;
      const [quitado] = arr.splice(i, 1);
      if (lista === "ingredientes") cfg.saboresClasicos.forEach((s) => { s.ingredientes = s.ingredientes.filter((id) => id !== quitado.id); });
      marcarCambios(); irA(pestana);
      anunciar(`${quitado.nombre} quitado.`);
      return;
    }
    const j = accion === "subir" ? i - 1 : i + 1;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    marcarCambios(); irA(pestana);
    const nuevo = document.querySelectorAll(`[data-accion="${accion}"][data-lista="${lista}"]`)[j];
    (nuevo && !nuevo.disabled ? nuevo : document.querySelector(`[data-accion="${accion === "subir" ? "bajar" : "subir"}"][data-lista="${lista}"][data-i="${j}"]`))?.focus();
  }

  /* ============================================================
     5. PEDIDOS
     ============================================================ */
  const fechaLocal = (iso) => new Date(iso).toLocaleString("es-PE", { timeZone: D.negocio.zonaHoraria, dateStyle: "short", timeStyle: "short" });
  const diaLocal = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: D.negocio.zonaHoraria });

  /* ---------- Pedidos desde la base de datos ---------- */
  const ESTADOS = [
    ["recibido", "Recibido"], ["preparando", "Preparando"], ["en_camino", "En camino / listo"],
    ["entregado", "Entregado"], ["cancelado", "Cancelado"],
  ];
  let pedidosBD = null;             // última respuesta de /api/admin/pedidos
  let errorPedidosBD = "";
  let relojPedidos = null;

  async function cargarPedidosBD() {
    try {
      pedidosBD = await DP_API.adminPedidos(claveBD, { limite: 200 });
      errorPedidosBD = "";
    } catch (err) {
      if (err.estado === 401) return sesionVencida();
      errorPedidosBD = err.message;
    }
    if (pestana === "pedidos" && !$("panel").hidden) {
      const abiertos = [...document.querySelectorAll(".adm-pedido details[open]")].map((d) => d.dataset.codigo);
      $("contenido").innerHTML = dibujarPedidos();
      abiertos.forEach((c) => { const d = document.querySelector(`details[data-codigo="${c}"]`); if (d) d.open = true; });
    }
  }

  const dineroSoles = (v) => dinero(Math.round(Number(v || 0) * 100));

  function dibujarPedidosBD() {
    if (!pedidosBD) return `${titulo("Pedidos")}<p class="adm-vacio">${errorPedidosBD ? esc(`No se pudieron cargar los pedidos: ${errorPedidosBD}`) : "Cargando pedidos…"}</p>`;
    const lista = pedidosBD.pedidos;
    const filas = lista.map((p) => {
      const pizzas = p.items.map((it) => `
        <li><strong>${it.cantidad} × Pizza ${esc(it.tamano)}</strong> (${it.tajadas} tajadas) · ${dineroSoles(it.subtotal)}
          <ul>${it.grupos.map((g) => `<li>${esc(g.donde)}: ${esc(g.que)}</li>`).join("")}</ul></li>`).join("");
      const extras = p.extras.map((x) => `<li>${x.cantidad} × ${esc(x.nombre)} · ${dineroSoles(x.subtotal)}</li>`).join("");
      const terminado = p.estado === "entregado" || p.estado === "cancelado";
      return `
      <article class="adm-pedido ${terminado ? "adm-atendido" : ""}">
        <header>
          <div>
            <h3>${esc(p.cliente.nombre)} <span class="adm-numero">#${esc(p.codigo)}</span></h3>
            <p>${esc(fechaLocal(p.creadoEn))} · ${p.entrega.tipo === "delivery" ? "Delivery" : "Recojo en local"} · ${esc(p.pago.nombre)} · <a href="tel:${esc(String(p.cliente.telefono).replace(/[^\d+]/g, ""))}">${esc(p.cliente.telefono)}</a></p>
          </div>
          <strong class="adm-total">${dineroSoles(p.total)}</strong>
        </header>
        <details data-codigo="${esc(p.codigo)}">
          <summary>Ver el detalle del pedido</summary>
          <div class="adm-detalle">
            ${p.entrega.tipo === "delivery" ? `<p><strong>Dirección:</strong> ${esc(p.entrega.direccion)}${p.entrega.referencia ? ` (${esc(p.entrega.referencia)})` : ""}</p>` : ""}
            <ul class="adm-items">${pizzas}${extras}</ul>
            ${p.costoDelivery ? `<p>Delivery: ${dineroSoles(p.costoDelivery)}</p>` : ""}
            ${p.pago.pagaCon ? `<p>Paga con ${dineroSoles(p.pago.pagaCon)} (vuelto ${dineroSoles(p.pago.pagaCon - p.total)})</p>` : ""}
            ${p.notas ? `<p><strong>Notas:</strong> ${esc(p.notas)}</p>` : ""}
          </div>
        </details>
        <div class="adm-pie-fila">
          <label class="adm-estado-sel"><span>Estado</span>
            <select data-estado-pedido="${esc(p.codigo)}">${ESTADOS.map(([v, n]) => `<option value="${v}" ${v === p.estado ? "selected" : ""}>${n}</option>`).join("")}</select>
          </label>
          <div class="adm-acciones">
            ${p.mensaje ? `<button type="button" class="adm-mini" data-copiar-bd="${esc(p.codigo)}">Copiar mensaje</button>` : ""}
          </div>
        </div>
      </article>`;
    }).join("");
    return `
      ${titulo("Pedidos", `Pedidos guardados en la base de datos, de todos los clientes. Para la cocina, abre <a href="cocina.html" target="_blank" rel="noopener">la pantalla de cocina</a>.`)}
      <div class="adm-resumen">
        <p><strong>${pedidosBD.hoy.cantidad}</strong> pedido${pedidosBD.hoy.cantidad === 1 ? "" : "s"} hoy</p>
        <p><strong>${dineroSoles(pedidosBD.hoy.total)}</strong> vendidos hoy</p>
        <p><strong>${lista.filter((p) => ["recibido", "preparando", "en_camino"].includes(p.estado)).length}</strong> en curso</p>
      </div>
      ${errorPedidosBD ? `<p class="adm-error">No se pudo actualizar: ${esc(errorPedidosBD)}</p>` : ""}
      <div class="adm-lista">${filas || '<p class="adm-vacio">Todavía no hay pedidos.</p>'}</div>
      <div class="adm-fondo-lista"><button type="button" class="boton boton-borde" data-recargar-pedidos>Actualizar</button></div>`;
  }

  async function cambiarEstado(select) {
    const codigo = select.dataset.estadoPedido;
    select.disabled = true;
    try {
      const { pedido } = await DP_API.adminEstado(claveBD, codigo, select.value);
      const i = pedidosBD.pedidos.findIndex((p) => p.codigo === codigo);
      if (i >= 0) pedidosBD.pedidos[i] = pedido;
      anunciar(`Pedido ${codigo}: ${select.selectedOptions[0].textContent}.`);
      select.closest(".adm-pedido").classList.toggle("adm-atendido", ["entregado", "cancelado"].includes(pedido.estado));
    } catch (err) {
      if (err.estado === 401) return sesionVencida();
      anunciar(`No se pudo cambiar el estado: ${err.message}`);
      const p = pedidosBD.pedidos.find((x) => x.codigo === codigo);
      if (p) select.value = p.estado;
    } finally {
      select.disabled = false;
    }
  }

  function dibujarPedidos() {
    if (modoBD) return dibujarPedidosBD();
    const lista = A.pedidos();
    const hoy = lista.filter((p) => diaLocal(p.fecha) === diaLocal(Date.now()));
    const totalHoy = hoy.reduce((s, p) => s + (p.total || 0), 0);
    const filas = lista.map((p) => `
      <article class="adm-pedido ${p.atendido ? "adm-atendido" : ""}">
        <header>
          <div>
            <h3>${esc(p.nombre)} <span class="adm-numero">${esc(p.numero)}</span></h3>
            <p>${esc(fechaLocal(p.fecha))} · ${p.entrega === "delivery" ? "Delivery" : "Recojo en local"} · ${esc(p.pago)} · <a href="tel:${esc(String(p.telefono).replace(/[^\d+]/g, ""))}">${esc(p.telefono)}</a></p>
          </div>
          <strong class="adm-total">${dinero(p.total || 0)}</strong>
        </header>
        <details>
          <summary>Ver el detalle del pedido</summary>
          <pre class="adm-mensaje" tabindex="0">${esc(p.mensaje)}</pre>
        </details>
        <div class="adm-pie-fila">
          <label class="adm-interruptor"><input type="checkbox" data-atendido="${esc(p.numero)}" ${p.atendido ? "checked" : ""}><span>Ya lo atendimos</span></label>
          <div class="adm-acciones">
            <button type="button" class="adm-mini" data-copiar="${esc(p.numero)}">Copiar mensaje</button>
            <button type="button" class="adm-mini adm-peligro" data-borrar-pedido="${esc(p.numero)}">Borrar</button>
          </div>
        </div>
      </article>`).join("");
    return `
      ${titulo("Pedidos", "Aquí aparecen los pedidos que se hicieron desde este navegador. El pedido real le llega al negocio por WhatsApp.")}
      <div class="adm-resumen">
        <p><strong>${hoy.length}</strong> pedido${hoy.length === 1 ? "" : "s"} hoy</p>
        <p><strong>${dinero(totalHoy)}</strong> en pedidos de hoy</p>
        <p><strong>${lista.length}</strong> guardados en total</p>
      </div>
      <div class="adm-lista">${filas || '<p class="adm-vacio">Todavía no hay pedidos guardados en este navegador.</p>'}</div>
      ${lista.length ? '<div class="adm-fondo-lista"><button type="button" class="boton boton-borde adm-peligro" data-vaciar-pedidos>Vaciar el historial</button></div>' : ""}`;
  }

  async function copiarTexto(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch {
      const aux = document.createElement("textarea");
      aux.value = texto; document.body.appendChild(aux); aux.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { /* sin permiso */ }
      aux.remove();
      return ok;
    }
  }

  async function copiarConAviso(boton, texto, etiqueta) {
    const ok = await copiarTexto(texto);
    boton.textContent = ok ? "Copiado" : "No se pudo copiar";
    anunciar(ok ? "Copiado." : "No se pudo copiar. Selecciona el texto y cópialo a mano.");
    setTimeout(() => { boton.textContent = etiqueta; }, 2200);
  }

  /* ============================================================
     6. SEGURIDAD Y COPIA DE SEGURIDAD
     ============================================================ */
  function codigoDataJs() {
    const copia = { admin: { claveInicial: (D.admin && D.admin.claveInicial) || "donpizzas2026" }, ...cfg };
    return `/* Don Pizzas · configuración exportada desde el panel */\nconst DON_PIZZAS = ${JSON.stringify(copia, null, 2)};\n`;
  }

  function dibujarSeguridad() {
    return `
      ${titulo("Seguridad y copia de seguridad")}
      ${modoBD ? `
      <section class="adm-grupo" aria-labelledby="s-clave-bd">
        <h3 id="s-clave-bd">Contraseña del panel y de la cocina</h3>
        <p class="adm-texto">Con base de datos, la contraseña es la variable <code>ADMIN_PASSWORD</code> del servidor. Para cambiarla: en Vercel ve a <em>Settings → Environment Variables</em>, edita <code>ADMIN_PASSWORD</code> y vuelve a publicar (<em>Deployments → Redeploy</em>). En tu PC, cámbiala en el archivo <code>.env</code> y reinicia el servidor.</p>
      </section>` : `
      <section class="adm-grupo" aria-labelledby="s-clave">
        <h3 id="s-clave">Cambiar la contraseña</h3>
        <form id="form-clave" novalidate>
          <div class="adm-rejilla">
            <div class="adm-campo"><label for="c-actual">Contraseña actual</label><input id="c-actual" type="password" autocomplete="current-password"></div>
            <div class="adm-campo"><label for="c-nueva">Contraseña nueva</label><input id="c-nueva" type="password" autocomplete="new-password"><small>Mínimo 6 caracteres.</small></div>
            <div class="adm-campo"><label for="c-repite">Repite la nueva</label><input id="c-repite" type="password" autocomplete="new-password"></div>
          </div>
          <p class="adm-error" id="clave-msj" role="alert" hidden></p>
          <button class="boton boton-verde" type="submit">Cambiar contraseña</button>
        </form>
        <p class="adm-texto">Esta contraseña es una barrera sencilla: sirve para que un cliente curioso no entre al panel, pero no es seguridad fuerte. No guardes aquí nada que no quieras que se pueda ver.</p>
      </section>`}

      <section class="adm-grupo" aria-labelledby="s-copia">
        <h3 id="s-copia">${modoBD ? "Copia de respaldo para data.js" : "Hacer que los cambios lleguen a todos los clientes"}</h3>
        <p class="adm-texto">${modoBD
          ? "Tus cambios ya están en la base de datos. Si quieres que data.js (el respaldo que se usa cuando la base no responde) tenga los mismos datos, copia este código y reemplaza el contenido de <code>data.js</code> en GitHub."
          : "Lo que guardas en este panel se ve solo en este navegador. Para que lo vean todos tus clientes: copia este código, reemplaza todo el contenido de <code>data.js</code> en GitHub y confirma el cambio (Vercel publica solo)."}</p>
        <textarea class="adm-codigo" id="codigo" readonly rows="8" aria-label="Código para data.js">${esc(codigoDataJs())}</textarea>
        <button type="button" class="boton boton-verde" data-copiar-codigo>Copiar código para data.js</button>
      </section>

      <section class="adm-grupo" aria-labelledby="s-importar">
        <h3 id="s-importar">Cargar una configuración</h3>
        <p class="adm-texto">Pega aquí el contenido de un <code>data.js</code> o una copia exportada. Se carga como cambios sin guardar, y los confirmas con «Guardar cambios».</p>
        <div class="adm-campo"><label for="importar">Configuración</label><textarea id="importar" rows="5" class="adm-codigo"></textarea></div>
        <p class="adm-error" id="importar-msj" role="alert" hidden></p>
        <button type="button" class="boton boton-borde" data-importar>Cargar</button>
      </section>

      <section class="adm-grupo" aria-labelledby="s-reset">
        <h3 id="s-reset">Volver a los valores de data.js</h3>
        <p class="adm-texto">${modoBD
          ? "Carga los valores de <code>data.js</code> como cambios sin guardar. Si luego pulsas «Guardar cambios», reemplazan lo que hay en la base de datos. No toca los pedidos."
          : "Borra los cambios guardados en este navegador y vuelve a lo que dice <code>data.js</code>. No toca el historial de pedidos."}</p>
        <button type="button" class="boton boton-borde adm-peligro" data-restaurar>${modoBD ? "Cargar los valores de data.js" : "Borrar mis cambios"}</button>
      </section>`;
  }

  function cambiarClave(e) {
    e.preventDefault();
    const msj = $("clave-msj");
    const decir = (t, ok = false) => { msj.hidden = false; msj.textContent = t; msj.classList.toggle("adm-ok", ok); };
    if (!A.claveCorrecta($("c-actual").value)) return decir("La contraseña actual no es correcta.");
    const nueva = $("c-nueva").value;
    if (nueva.length < 6) return decir("La contraseña nueva debe tener al menos 6 caracteres.");
    if (nueva !== $("c-repite").value) return decir("Las dos contraseñas nuevas no coinciden.");
    if (!A.cambiarClave(nueva)) return decir("No se pudo guardar: el navegador bloquea el almacenamiento.");
    $("c-actual").value = $("c-nueva").value = $("c-repite").value = "";
    $("aviso-clave").hidden = true;
    decir("Contraseña cambiada. Úsala la próxima vez que entres.", true);
    anunciar("Contraseña cambiada.");
  }

  function importar() {
    const msj = $("importar-msj");
    const decir = (t, ok = false) => { msj.hidden = false; msj.textContent = t; msj.classList.toggle("adm-ok", ok); };
    let texto = $("importar").value.trim().replace(/^\/\*[\s\S]*?\*\/\s*/, "").replace(/^(const|let|var)\s+DON_PIZZAS\s*=\s*/, "").replace(/;\s*$/, "");
    if (!texto) return decir("Pega primero la configuración.");
    let datos;
    try { datos = JSON.parse(texto); } catch { return decir("No se pudo leer. Pega el código exportado desde este panel (formato JSON), no un data.js con comentarios."); }
    const candidata = { ...A.configActual(), ...datos };
    const problemas = A.validarConfig(candidata);
    if (problemas.length) return decir(`La configuración tiene problemas: ${problemas.slice(0, 3).join(" ")}`);
    ["negocio", "horarios", "delivery", "tamanos", "tamanoInicial", "ingredientes", "saboresClasicos", "extras", "pagos"].forEach((k) => { cfg[k] = candidata[k]; });
    marcarCambios();
    irA("seguridad");
    anunciar("Configuración cargada. Falta guardar los cambios.");
  }

  /* ============================================================
     7. EVENTOS E INICIO
     ============================================================ */
  $("form-acceso").addEventListener("submit", intentarEntrar);
  $("salir").addEventListener("click", cerrarSesion);
  $("guardar").addEventListener("click", guardar);
  $("descartar").addEventListener("click", descartar);

  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) irA(b.dataset.tab);
  });
  $("tabs").addEventListener("keydown", (e) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const ids = PESTANAS.map((p) => p.id);
    let i = ids.indexOf(pestana);
    i = e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length;
    irA(ids[i]);
    $(`tab-${ids[i]}`).focus();
  });
  $("aviso-clave").addEventListener("click", (e) => { if (e.target.closest("[data-ir]")) { irA("seguridad"); $("tab-seguridad").focus(); } });

  // Edición: cada campo escribe directamente en "cfg" usando su ruta.
  function escribirRuta(ruta, valor) {
    const partes = ruta.split(".");
    const ultimo = partes.pop();
    let o = cfg;
    for (const k of partes) o = o[k];
    o[ultimo] = valor;
  }
  function alEditar(e) {
    const el = e.target;
    if (el.dataset.ing !== undefined) {
      const s = cfg.saboresClasicos[Number(el.dataset.sabor)];
      s.ingredientes = s.ingredientes.filter((id) => id !== el.dataset.ing);
      if (el.checked) s.ingredientes.push(el.dataset.ing);
      marcarCambios();
      return;
    }
    if (el.dataset.estadoPedido !== undefined) { if (e.type === "change") cambiarEstado(el); return; }
    if (el.dataset.atendido !== undefined) { A.marcarAtendido(el.dataset.atendido, el.checked); el.closest(".adm-pedido").classList.toggle("adm-atendido", el.checked); return; }
    if (!el.dataset.ruta) return;
    const tipo = el.dataset.tipo;
    const valor = tipo === "bool" ? el.checked
      : tipo === "num" || tipo === "int" ? (el.value === "" ? NaN : Number(el.value))
      : el.value;
    escribirRuta(el.dataset.ruta, tipo === "int" && Number.isFinite(valor) ? Math.round(valor) : valor);
    if (tipo === "bool") el.closest(".adm-fila")?.classList.toggle("adm-apagada", !el.checked);
    marcarCambios();
  }
  $("contenido").addEventListener("input", (e) => { if (e.target.type !== "checkbox" && e.target.tagName !== "SELECT") alEditar(e); });
  $("contenido").addEventListener("change", alEditar);

  $("contenido").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.accion === "agregar-turno") {
      const h = cfg.horarios[Number(b.dataset.i)];
      h.turnos.push(h.turnos.length ? { abre: "12:00", cierra: "15:00" } : { abre: "17:00", cierra: "23:00" });
      marcarCambios(); irA(pestana); return;
    }
    if (b.dataset.accion === "quitar-turno") {
      cfg.horarios[Number(b.dataset.i)].turnos.splice(Number(b.dataset.j), 1);
      marcarCambios(); irA(pestana); return;
    }
    if (b.dataset.accion) return accionDeLista(b);
    if (b.dataset.copiar) { const p = A.pedidos().find((x) => x.numero === b.dataset.copiar); if (p) copiarConAviso(b, p.mensaje, "Copiar mensaje"); return; }
    if (b.dataset.borrarPedido) { if (confirmar(b, "¿Seguro?")) { A.borrarPedido(b.dataset.borrarPedido); irA("pedidos"); anunciar("Pedido borrado."); } return; }
    if (b.hasAttribute("data-vaciar-pedidos")) { if (confirmar(b)) { A.vaciarPedidos(); irA("pedidos"); anunciar("Historial vaciado."); } return; }
    if (b.hasAttribute("data-copiar-codigo")) { copiarConAviso(b, $("codigo").value, "Copiar código para data.js"); return; }
    if (b.hasAttribute("data-importar")) { importar(); return; }
    if (b.dataset.copiarBd) { const p = pedidosBD && pedidosBD.pedidos.find((x) => x.codigo === b.dataset.copiarBd); if (p) copiarConAviso(b, p.mensaje, "Copiar mensaje"); return; }
    if (b.hasAttribute("data-recargar-pedidos")) { cargarPedidosBD(); anunciar("Actualizando pedidos."); return; }
    if (b.hasAttribute("data-restaurar") && modoBD) {
      if (!confirmar(b)) return;
      const base = A.porDefecto();
      ["negocio", "horarios", "delivery", "tamanos", "tamanoInicial", "ingredientes", "saboresClasicos", "extras", "pagos"].forEach((k) => { cfg[k] = base[k]; });
      marcarCambios();
      irA("seguridad");
      anunciar("Valores de data.js cargados. Falta guardar los cambios.");
      return;
    }
    if (b.hasAttribute("data-restaurar")) {
      if (!confirmar(b)) return;
      A.restaurar();
      hayCambios = false;
      location.reload();             // vuelve a cargar data.js limpio; la sesión sigue abierta
    }
  });
  $("contenido").addEventListener("submit", (e) => { if (e.target.id === "form-clave") cambiarClave(e); });

  window.addEventListener("beforeunload", (e) => { if (hayCambios) { e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("storage", () => { if (!$("panel").hidden && pestana === "pedidos") irA("pedidos"); });

  if (conBD && leerSesion(K_CLAVE_BD)) {
    modoBD = true;
    claveBD = leerSesion(K_CLAVE_BD);
    abrirPanel();
  } else if (!conBD && A.sesionActiva()) abrirPanel();
  else mostrarAcceso();
  if (conBD) $("acceso-texto").textContent = "Escribe la contraseña del negocio (ADMIN_PASSWORD).";
});
