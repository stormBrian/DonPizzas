/* ============================================================
   DON PIZZAS · Pantalla de cocina (Etapa 4)
   ------------------------------------------------------------
   - Pide la contraseña del negocio (ADMIN_PASSWORD del servidor).
   - Cada 8 segundos consulta /api/admin/pedidos?activos=1.
   - Suena una alerta cuando entra un pedido nuevo.
   - Cada pedido muestra el detalle por tajadas y un botón para
     pasarlo al siguiente estado con un clic.
   ============================================================ */
DP_API.listo.then(() => {
  "use strict";

  const D = DON_PIZZAS;
  const CADA_MS = 8000;
  const K_CLAVE = "donpizzas.claveapi.v1";     // la misma sesión que el panel
  const K_SONIDO = "donpizzas.cocina.sonido";
  const COLUMNAS = ["recibido", "preparando", "en_camino"];

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dinero = (v) => `${D.negocio.moneda} ${Number(v || 0).toFixed(2)}`;
  const anunciar = (t) => { $("anuncio").textContent = ""; setTimeout(() => { $("anuncio").textContent = t; }, 50); };
  const hora = (iso) => new Date(iso).toLocaleTimeString("es-PE", { hour: "numeric", minute: "2-digit", timeZone: D.negocio.zonaHoraria });
  const leer = (k) => { try { return sessionStorage.getItem(k) || ""; } catch { return ""; } };
  const guardar = (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch { /* sin acceso */ } };

  let clave = "";
  let pedidos = [];
  let conocidos = null;           // códigos ya vistos; null = primera carga (no suena)
  let reloj = null;
  let nuevosSinVer = 0;
  const recientes = new Set();     // pedidos nuevos que aún no se tocaron
  let sonidoActivo = (() => { try { return localStorage.getItem(K_SONIDO) !== "no"; } catch { return true; } })();

  /* ---------- Sonido (Web Audio: no necesita archivos) ---------- */
  let audio = null;
  function prepararAudio() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
    } catch { audio = null; }
    actualizarBotonSonido();
  }
  function sonar() {
    if (!sonidoActivo || !audio) return;
    if (audio.state === "suspended") audio.resume();
    const t0 = audio.currentTime;
    [0, 0.25, 0.5].forEach((d, i) => {
      const osc = audio.createOscillator();
      const vol = audio.createGain();
      osc.type = "triangle";
      osc.frequency.value = i === 2 ? 1175 : 880;
      vol.gain.setValueAtTime(0.0001, t0 + d);
      vol.gain.exponentialRampToValueAtTime(0.5, t0 + d + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.22);
      osc.connect(vol).connect(audio.destination);
      osc.start(t0 + d);
      osc.stop(t0 + d + 0.25);
    });
  }
  function actualizarBotonSonido() {
    const b = $("sonido");
    const bloqueado = sonidoActivo && (!audio || audio.state !== "running");
    b.textContent = !sonidoActivo ? "Sonido: no" : bloqueado ? "Toca para activar el sonido" : "Sonido: sí";
    b.setAttribute("aria-pressed", String(sonidoActivo));
    b.classList.toggle("coc-alerta", bloqueado);
  }

  /* ---------- Acceso ---------- */
  function mostrarAcceso(error = "") {
    clearInterval(reloj);
    $("acceso").hidden = false;
    $("tablero").hidden = true;
    ["salir", "sonido", "conexion"].forEach((id) => { $(id).hidden = true; });
    $("acceso-error").hidden = !error;
    $("acceso-error").textContent = error;
  }

  async function entrar(e) {
    e.preventDefault();
    prepararAudio();                        // el clic permite activar el sonido
    const intento = $("clave").value;
    if (!intento) return mostrarAcceso("Escribe la contraseña.");
    const boton = $("form-acceso").querySelector("button");
    boton.disabled = true;
    try {
      const r = await DP_API.adminPedidos(intento, { activos: "1" });
      clave = intento;
      guardar(K_CLAVE, intento);
      $("clave").value = "";
      abrirTablero(r);
    } catch (err) {
      mostrarAcceso(err.estado === 401 ? "Contraseña incorrecta."
        : err.codigo === "sin_clave" ? "Falta configurar ADMIN_PASSWORD en el servidor."
        : `No se pudo conectar con el servidor: ${err.message}`);
      $("clave").focus();
    } finally {
      boton.disabled = false;
    }
  }

  function salir() {
    clave = "";
    guardar(K_CLAVE, "");
    conocidos = null;
    mostrarAcceso();
  }

  function abrirTablero(primera) {
    $("acceso").hidden = true;
    $("tablero").hidden = false;
    ["salir", "sonido", "conexion"].forEach((id) => { $(id).hidden = false; });
    actualizarBotonSonido();
    if (primera) recibir(primera); else consultar();
    clearInterval(reloj);
    reloj = setInterval(consultar, CADA_MS);
  }

  /* ---------- Consulta y avisos ---------- */
  async function consultar() {
    try {
      recibir(await DP_API.adminPedidos(clave, { activos: "1" }));
    } catch (err) {
      if (err.estado === 401) { guardar(K_CLAVE, ""); return mostrarAcceso("La contraseña cambió. Vuelve a entrar."); }
      $("conexion").textContent = "Sin conexión, reintentando…";
      $("conexion").className = "coc-conexion coc-sin";
    }
  }

  function recibir(r) {
    pedidos = r.pedidos.slice().sort((a, b) => new Date(a.creadoEn) - new Date(b.creadoEn)); // el más antiguo primero
    const codigos = new Set(pedidos.map((p) => p.codigo));
    if (conocidos) {
      const nuevos = pedidos.filter((p) => !conocidos.has(p.codigo) && p.estado === "recibido");
      if (nuevos.length) {
        sonar();
        nuevosSinVer += nuevos.length;
        anunciar(`${nuevos.length === 1 ? "Nuevo pedido" : `${nuevos.length} pedidos nuevos`}: ${nuevos.map((p) => p.codigo).join(", ")}`);
        nuevos.forEach((p) => recientes.add(p.codigo));
      }
    }
    conocidos = new Set([...(conocidos || []), ...codigos]);
    $("conexion").textContent = `En vivo · ${hora(r.ahora)}`;
    $("conexion").className = "coc-conexion";
    document.title = nuevosSinVer ? `(${nuevosSinVer}) Nuevo pedido · Cocina` : "Cocina · Don Pizzas";
    dibujar();
  }

  /* ---------- Tarjetas ---------- */
  const SIGUIENTE = {
    recibido: { estado: "preparando", texto: () => "Empezar a preparar" },
    preparando: { estado: "en_camino", texto: (p) => (p.entrega.tipo === "delivery" ? "Salió a reparto" : "Listo para recoger") },
    en_camino: { estado: "entregado", texto: () => "Entregado" },
  };
  const ANTERIOR = { preparando: "recibido", en_camino: "preparando" };

  function minutos(iso) {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
    return m < 1 ? "recién" : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h ${m % 60} min`;
  }

  function tarjeta(p) {
    const sig = SIGUIENTE[p.estado];
    const espera = (Date.now() - new Date(p.creadoEn)) / 60000;
    const pizzas = p.items.map((it) => `
      <li class="coc-pizza">
        <strong>${it.cantidad > 1 ? `${it.cantidad} × ` : ""}${esc(it.tamano)} · ${it.tajadas} tajadas</strong>
        <ul>${it.grupos.map((g) => `<li><span>${esc(g.donde)}:</span> ${esc(g.que)}</li>`).join("")}</ul>
      </li>`).join("");
    const extras = p.extras.length ? `<ul class="coc-extras">${p.extras.map((x) => `<li>${x.cantidad} × ${esc(x.nombre)}</li>`).join("")}</ul>` : "";
    return `
      <article class="coc-tarjeta ${recientes.has(p.codigo) ? "coc-nuevo" : ""} ${espera > 30 ? "coc-tarde" : ""}" data-codigo="${esc(p.codigo)}">
        <header>
          <h3>#${esc(p.codigo)}</h3>
          <span class="coc-tiempo" title="${esc(hora(p.creadoEn))}">${minutos(p.creadoEn)}</span>
        </header>
        <p class="coc-cliente"><strong>${esc(p.cliente.nombre)}</strong> · ${p.entrega.tipo === "delivery" ? "🛵 Delivery" : "🏠 Recojo"}</p>
        ${p.entrega.tipo === "delivery" ? `<p class="coc-dir">${esc(p.entrega.direccion)}${p.entrega.referencia ? ` · ${esc(p.entrega.referencia)}` : ""}</p>` : ""}
        <ul class="coc-pizzas">${pizzas}</ul>
        ${extras}
        ${p.notas ? `<p class="coc-notas"><strong>Nota:</strong> ${esc(p.notas)}</p>` : ""}
        <p class="coc-pago">${esc(p.pago.nombre)} · <strong>${dinero(p.total)}</strong>${p.pago.pagaCon ? ` · paga con ${dinero(p.pago.pagaCon)}` : ""}</p>
        <div class="coc-botones">
          ${sig ? `<button type="button" class="boton boton-verde" data-estado="${sig.estado}">${esc(sig.texto(p))}</button>` : ""}
          <div class="coc-secundarios">
            ${ANTERIOR[p.estado] ? `<button type="button" class="adm-mini" data-estado="${ANTERIOR[p.estado]}">Volver atrás</button>` : ""}
            <button type="button" class="adm-mini adm-peligro" data-estado="cancelado" data-confirmar>Cancelar</button>
          </div>
        </div>
      </article>`;
  }

  function dibujar() {
    COLUMNAS.forEach((estado) => {
      const lista = pedidos.filter((p) => p.estado === estado);
      $(`n-${estado}`).textContent = lista.length;
      $(`lista-${estado}`).innerHTML = lista.map(tarjeta).join("") || '<p class="coc-vacio">Sin pedidos</p>';
    });
  }

  async function cambiar(boton) {
    const art = boton.closest(".coc-tarjeta");
    const codigo = art.dataset.codigo;
    if (boton.hasAttribute("data-confirmar") && !boton.dataset.armado) {
      boton.dataset.armado = "1";
      boton.textContent = "¿Seguro? Toca otra vez";
      setTimeout(() => { if (boton.isConnected) { delete boton.dataset.armado; boton.textContent = "Cancelar"; } }, 4000);
      return;
    }
    art.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    try {
      const { pedido } = await DP_API.adminEstado(clave, codigo, boton.dataset.estado);
      const i = pedidos.findIndex((p) => p.codigo === codigo);
      if (i >= 0) pedidos[i] = pedido;
      dibujar();
      anunciar(`Pedido ${codigo} actualizado.`);
    } catch (err) {
      if (err.estado === 401) { guardar(K_CLAVE, ""); return mostrarAcceso("La contraseña cambió. Vuelve a entrar."); }
      art.querySelectorAll("button").forEach((b) => { b.disabled = false; });
      anunciar(`No se pudo actualizar: ${err.message}`);
    }
  }

  /* ---------- Eventos ---------- */
  $("form-acceso").addEventListener("submit", entrar);
  $("salir").addEventListener("click", salir);
  $("sonido").addEventListener("click", () => {
    const bloqueado = sonidoActivo && (!audio || audio.state !== "running");
    if (bloqueado) { prepararAudio(); sonar(); return; }
    sonidoActivo = !sonidoActivo;
    try { localStorage.setItem(K_SONIDO, sonidoActivo ? "si" : "no"); } catch { /* sin acceso */ }
    if (sonidoActivo) { prepararAudio(); sonar(); }
    actualizarBotonSonido();
  });
  $("tablero").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-estado]");
    if (b) cambiar(b);
    // Al tocar la pantalla se dan por vistos los pedidos nuevos.
    if (nuevosSinVer || recientes.size) {
      nuevosSinVer = 0;
      recientes.clear();
      document.title = "Cocina · Don Pizzas";
      document.querySelectorAll(".coc-nuevo").forEach((a) => a.classList.remove("coc-nuevo"));
    }
  });
  document.addEventListener("pointerdown", () => { if (audio && audio.state === "suspended") { audio.resume().then(actualizarBotonSonido); } }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && clave) consultar(); });
  setInterval(() => { if (clave && !$("tablero").hidden) document.querySelectorAll(".coc-tarjeta").forEach((art) => {
    const p = pedidos.find((x) => x.codigo === art.dataset.codigo);
    if (p) art.querySelector(".coc-tiempo").textContent = minutos(p.creadoEn);
  }); }, 30000);

  /* ---------- Inicio ---------- */
  clave = leer(K_CLAVE);
  if (clave) { prepararAudio(); abrirTablero(); } else mostrarAcceso();
});
