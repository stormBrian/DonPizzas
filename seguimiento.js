/* ============================================================
   DON PIZZAS · Seguimiento del pedido para el cliente (Etapa 4)
   ------------------------------------------------------------
   Abre una ventana con el estado del pedido cuando la dirección
   trae ?pedido=DP-1001, o cuando el cliente toca «Seguir mi
   pedido». Pregunta el estado a /api/pedidos cada 8 segundos y se
   detiene cuando el pedido se entrega o se cancela.
   ============================================================ */
const DP_SEGUIMIENTO = (() => {
  "use strict";

  const CADA_MS = 8000;
  const PASOS = ["recibido", "preparando", "en_camino", "entregado"];
  const textos = (tipo) => ({
    recibido: { titulo: "Recibido", detalle: "Don Pizzas recibió tu pedido." },
    preparando: { titulo: "En el horno", detalle: "Estamos preparando tu pizza." },
    en_camino: tipo === "recojo"
      ? { titulo: "Listo para recoger", detalle: "Tu pedido te espera en el local." }
      : { titulo: "En camino", detalle: "El repartidor va hacia tu dirección." },
    entregado: { titulo: "Entregado", detalle: "¡Buen provecho!" },
    cancelado: { titulo: "Cancelado", detalle: "Este pedido fue cancelado. Escríbenos por WhatsApp si tienes dudas." },
  });

  let dialogo = null;
  let reloj = null;
  let codigoActual = "";
  let ultimoEstado = "";

  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const moneda = () => (window.DON_PIZZAS && DON_PIZZAS.negocio && DON_PIZZAS.negocio.moneda) || "S/";
  const hora = (iso) => new Date(iso).toLocaleTimeString("es-PE", { hour: "numeric", minute: "2-digit", timeZone: (DON_PIZZAS.negocio || {}).zonaHoraria || undefined });

  function crear() {
    dialogo = document.createElement("dialog");
    dialogo.className = "seguimiento";
    dialogo.setAttribute("aria-labelledby", "seg-titulo");
    dialogo.innerHTML = `
      <div class="seg-cab">
        <h2 id="seg-titulo">Tu pedido</h2>
        <button type="button" class="seg-cerrar" aria-label="Cerrar">×</button>
      </div>
      <div id="seg-cuerpo" aria-live="polite"></div>`;
    document.body.appendChild(dialogo);
    dialogo.querySelector(".seg-cerrar").addEventListener("click", cerrar);
    dialogo.addEventListener("close", detener);
    dialogo.addEventListener("click", (e) => { if (e.target === dialogo) cerrar(); });
  }

  function pintar(html) { dialogo.querySelector("#seg-cuerpo").innerHTML = html; }

  function pintarPedido(p) {
    const t = textos(p.tipoEntrega);
    const actual = t[p.estado];
    const indice = PASOS.indexOf(p.estado);
    const pasos = p.estado === "cancelado" ? "" : `
      <ol class="seg-pasos">
        ${PASOS.map((paso, i) => `
          <li class="${i < indice ? "hecho" : i === indice ? "actual" : ""}">
            <span class="seg-bola" aria-hidden="true">${i < indice ? "✓" : i + 1}</span>
            <span>${esc(t[paso].titulo)}${i === indice ? '<span class="solo-lector"> (estado actual)</span>' : ""}</span>
          </li>`).join("")}
      </ol>`;
    pintar(`
      <p class="seg-codigo">Pedido <strong>#${esc(p.codigo)}</strong> · ${p.pizzas} pizza${p.pizzas === 1 ? "" : "s"} · ${moneda()} ${Number(p.total).toFixed(2)}</p>
      <div class="seg-estado seg-${esc(p.estado)}">
        <strong>${esc(actual.titulo)}</strong>
        <span>${esc(actual.detalle)}</span>
      </div>
      ${pasos}
      <p class="seg-nota">${p.estado === "entregado" || p.estado === "cancelado"
        ? `Actualizado a las ${esc(hora(p.actualizadoEn))}`
        : `Pedido hecho a las ${esc(hora(p.creadoEn))}. Esta pantalla se actualiza sola.`.replace("m.. ", "m. ")}</p>`);
    if (ultimoEstado && ultimoEstado !== p.estado && navigator.vibrate) navigator.vibrate(200);
    ultimoEstado = p.estado;
  }

  async function consultar() {
    try {
      const { pedido } = await DP_API.estadoPedido(codigoActual);
      pintarPedido(pedido);
      if (pedido.estado === "entregado" || pedido.estado === "cancelado") detener();
    } catch (e) {
      if (e.estado === 404 || e.estado === 400) {
        pintar(`<p class="seg-error">No encontramos el pedido <strong>#${esc(codigoActual)}</strong>. Revisa el código.</p>`);
        detener();
      } else if (!ultimoEstado) {
        pintar(`<p class="seg-error">No pudimos consultar tu pedido ahora. Lo intentamos de nuevo en unos segundos.</p>`);
      }
      // Si ya se mostró un estado, se deja en pantalla y se reintenta.
    }
  }

  function detener() { clearInterval(reloj); reloj = null; }

  function abrir(codigo) {
    codigoActual = String(codigo || "").trim().replace(/^#/, "").toUpperCase();
    if (!codigoActual) return;
    if (!dialogo) crear();
    ultimoEstado = "";
    pintar('<p class="seg-cargando">Consultando tu pedido…</p>');
    // La dirección queda con ?pedido=..., así al recargar sigue abierto.
    const u = new URL(location.href);
    u.searchParams.set("pedido", codigoActual);
    u.hash = "";
    history.replaceState(null, "", u);
    if (!dialogo.open) dialogo.showModal();
    detener();
    consultar();
    reloj = setInterval(() => { if (!document.hidden) consultar(); }, CADA_MS);
  }

  function cerrar() {
    detener();
    if (dialogo && dialogo.open) dialogo.close();
    const u = new URL(location.href);
    u.searchParams.delete("pedido");
    history.replaceState(null, "", u);
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden && reloj) consultar(); });

  const inicial = new URLSearchParams(location.search).get("pedido");
  if (inicial) DP_API.listo.then(() => abrir(inicial));

  return { abrir, cerrar };
})();

// Formulario «¿Ya pediste?» del pie de página.
document.getElementById("form-rastreo")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const campo = document.getElementById("codigo-rastreo");
  let codigo = campo.value.trim().replace(/^#/, "").toUpperCase();
  if (/^\d+$/.test(codigo)) codigo = `DP-${codigo}`;
  if (!/^DP-\d+$/.test(codigo)) { campo.setCustomValidity("Escribe un código como DP-1001."); campo.reportValidity(); return; }
  campo.setCustomValidity("");
  DP_SEGUIMIENTO.abrir(codigo);
});
document.getElementById("codigo-rastreo")?.addEventListener("input", (e) => e.target.setCustomValidity(""));

// Sin base de datos no hay seguimiento: se oculta el formulario.
DP_API.listo.then(() => {
  if (DP_API.modo() !== "bd") document.getElementById("form-rastreo")?.closest("section")?.setAttribute("hidden", "");
});
