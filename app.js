/* ============================================================
   DON PIZZAS · Lógica
   Lee todo de DON_PIZZAS: los datos de data.js o, si hay base de
   datos, los que trae api.js desde /api/menu. Aquí no hay precios,
   horarios ni textos del negocio escritos a mano.

   Secciones:
     1. Utilidades
     2. Horario (Abierto / Cerrado)
     3. Pizza: dibujo y selección de tajadas
     4. Pizza: ingredientes, sabores y mitad y mitad
     5. Precio de la pizza y barra inferior
     6. Extras y bebidas
     7. Pedido (resumen y totales)
     8. Formulario, pago y WhatsApp
     9. Eventos e inicio
   ============================================================ */
// Espera a que api.js intente traer el menú de la base de datos.
DP_API.listo.then(() => {
  "use strict";

  const D = DON_PIZZAS;
  const TAMANOS = D.tamanos.filter((t) => t.activo !== false);
  const INGREDIENTES = D.ingredientes.filter((g) => g.activo);
  const SABORES = D.saboresClasicos.filter((s) => s.activo);
  const EXTRAS = D.extras.filter((e) => e.activo);
  const MAX_CANTIDAD = 20; // máximo de unidades iguales por línea

  /* ============================================================
     1. UTILIDADES
     ============================================================ */

  const $ = (id) => document.getElementById(id);
  const centimos = (valor) => Math.round(valor * 100);                       // todo se calcula en céntimos
  const formatoCentimos = (c) => `${D.negocio.moneda} ${(c / 100).toFixed(2)}`;
  const formatoPrecio = (valor) => formatoCentimos(centimos(valor));
  const esc = (texto) => String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ruido = (semilla) => { const v = Math.sin(semilla * 127.1) * 43758.5453; return v - Math.floor(v); };
  const anunciar = (texto) => { $("anuncio").textContent = ""; setTimeout(() => { $("anuncio").textContent = texto; }, 50); };
  const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const irA = (elemento) => elemento.scrollIntoView({ behavior: sinMovimiento() ? "auto" : "smooth", block: "start" });

  /* ============================================================
     2. HORARIO: Abierto / Cerrado
     ============================================================ */

  const DIAS_EN = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  // "17:30" -> 1050 (minutos desde la medianoche)
  const aMinutos = (hora) => {
    const [h, m] = hora.split(":").map(Number);
    return h * 60 + m;
  };

  // "17:30" -> "5:30 p. m."
  const formatoHora = (hora) => {
    const minutos = aMinutos(hora) % 1440;
    const h = Math.floor(minutos / 60);
    const m = String(minutos % 60).padStart(2, "0");
    return `${h % 12 || 12}:${m} ${h < 12 ? "a. m." : "p. m."}`;
  };

  // Día y hora actuales en la zona horaria del negocio.
  function ahoraEnNegocio() {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: D.negocio.zonaHoraria, weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23",
    }).formatToParts(new Date());
    const valor = (tipo) => partes.find((p) => p.type === tipo).value;
    return { dia: DIAS_EN[valor("weekday")], minutos: (Number(valor("hour")) % 24) * 60 + Number(valor("minute")) };
  }

  // Un turno que cierra "antes" de abrir termina después de medianoche.
  const cruzaMedianoche = (turno) => aMinutos(turno.cierra) <= aMinutos(turno.abre);

  function proximaApertura(ahora) {
    for (let salto = 0; salto <= 7; salto++) {
      const dia = (ahora.dia + salto) % 7;
      const turnos = [...D.horarios[dia].turnos].sort((a, b) => aMinutos(a.abre) - aMinutos(b.abre));
      for (const turno of turnos) {
        if (salto > 0 || aMinutos(turno.abre) > ahora.minutos) return { salto, dia, abre: turno.abre };
      }
    }
    return null;
  }

  function calcularEstado(ahora) {
    // Turnos de ayer que siguen abiertos pasada la medianoche.
    for (const turno of D.horarios[(ahora.dia + 6) % 7].turnos) {
      if (cruzaMedianoche(turno) && ahora.minutos < aMinutos(turno.cierra)) {
        return { abierto: true, cierra: turno.cierra, faltan: aMinutos(turno.cierra) - ahora.minutos };
      }
    }
    // Turnos de hoy.
    for (const turno of D.horarios[ahora.dia].turnos) {
      const cruza = cruzaMedianoche(turno);
      const fin = cruza ? 1440 : aMinutos(turno.cierra);
      if (ahora.minutos >= aMinutos(turno.abre) && ahora.minutos < fin) {
        // Si cierra pasada la medianoche, se suman los minutos de madrugada.
        return { abierto: true, cierra: turno.cierra, faltan: fin - ahora.minutos + (cruza ? aMinutos(turno.cierra) : 0) };
      }
    }
    return { abierto: false, proxima: proximaApertura(ahora) };
  }

  function textoProxima(proxima) {
    if (!proxima) return "sin horario definido";
    const cuando = proxima.salto === 0 ? "hoy" : proxima.salto === 1 ? "mañana" : `el ${D.horarios[proxima.dia].dia.toLowerCase()}`;
    return `abre ${cuando} a las ${formatoHora(proxima.abre)}`;
  }

  const estadoDelLocal = () => calcularEstado(ahoraEnNegocio());

  function actualizarLocal() {
    const estado = estadoDelLocal();
    const pronto = estado.abierto && estado.faltan <= 30;
    $("local").classList.toggle("abierto", estado.abierto);
    $("local").classList.toggle("pronto", pronto);
    $("local-estado").textContent = estado.abierto ? "Abierto" : "Cerrado";
    $("local-detalle").textContent = estado.abierto
      ? `${pronto ? "cierra pronto, " : "hasta "}${pronto ? "a las " : "las "}${formatoHora(estado.cierra)}`
      : textoProxima(estado.proxima);

    // Aviso junto al formulario cuando el local está cerrado.
    const aviso = $("aviso-cerrado");
    aviso.hidden = estado.abierto;
    if (!estado.abierto) {
      aviso.textContent = D.negocio.aceptaPedidosCerrado
        ? `Don Pizzas está cerrado ahora (${textoProxima(estado.proxima)}). Puedes enviar tu pedido, pero la respuesta puede demorar.`
        : `Don Pizzas está cerrado ahora (${textoProxima(estado.proxima)}). Por ahora no recibimos pedidos fuera de horario.`;
    }
  }

  function dibujarPie() {
    const hoy = ahoraEnNegocio().dia;
    const rango = (turno) => `${formatoHora(turno.abre)} a ${formatoHora(turno.cierra)}`;
    // Lunes primero, domingo al final.
    $("horario").innerHTML = [1, 2, 3, 4, 5, 6, 0].map((dia) => {
      const h = D.horarios[dia];
      return `<div${dia === hoy ? ' class="hoy"' : ""}><dt>${h.dia}${dia === hoy ? " (hoy)" : ""}</dt><dd>${h.turnos.length ? h.turnos.map(rango).join(" y ") : "Cerrado"}</dd></div>`;
    }).join("");
    $("entrega-info").textContent = `Recojo en local: gratis. Delivery: ${formatoPrecio(D.delivery.costo)}. ${D.delivery.nota}`;
  }

  /* ============================================================
     3. PIZZA: DIBUJO Y SELECCIÓN DE TAJADAS
     ============================================================ */

  const estado = {
    tamanoId: (TAMANOS.find((t) => t.id === D.tamanoInicial) || TAMANOS[0]).id,
    tajadaActiva: null,   // 1 a N, o null si no hay
    destino: "tajada",    // "tajada" = solo la elegida, "todas" = toda la pizza
    porTajada: [],        // un Set de ids de ingredientes por tajada (posición 0 = tajada 1)
    mitadAbierta: false,
    aviso: "",
  };
  const tamanoActual = () => TAMANOS.find((t) => t.id === estado.tamanoId);
  const totalTajadas = () => estado.porTajada.length;

  const CENTRO = 300;     // centro del dibujo (el SVG mide 600 x 600)
  const RADIO_MAX = 250;  // radio de la pizza más grande
  const RADIO_MIN = 170;  // radio de la pizza más pequeña

  // Ángulo 0 = arriba; avanza en el sentido del reloj.
  const punto = (radio, angulo) => [CENTRO + radio * Math.sin(angulo), CENTRO - radio * Math.cos(angulo)];
  const xy = (p) => p.map((n) => n.toFixed(2)).join(" ");

  function sector(radio, desde, hasta) {
    const arcoLargo = hasta - desde > Math.PI ? 1 : 0;
    return `M ${CENTRO} ${CENTRO} L ${xy(punto(radio, desde))} A ${radio} ${radio} 0 ${arcoLargo} 1 ${xy(punto(radio, hasta))} Z`;
  }

  function arco(radio, desde, hasta) {
    return `M ${xy(punto(radio, desde))} A ${radio} ${radio} 0 0 1 ${xy(punto(radio, hasta))}`;
  }

  // Sector con el borde exterior ondulado, para el queso derretido.
  function sectorOndulado(radio, desde, hasta) {
    const pasos = 24;
    const puntos = [];
    for (let i = 0; i <= pasos; i++) {
      const a = desde + ((hasta - desde) * i) / pasos;
      puntos.push(xy(punto(radio + 3 * Math.sin(a * 11) + 2 * Math.sin(a * 24), a)));
    }
    return `M ${CENTRO} ${CENTRO} L ${puntos.join(" L ")} Z`;
  }

  // El radio crece con el diámetro en cm que pusiste en data.js.
  function radioPizza(tamano) {
    const medidas = TAMANOS.map((t) => t.diametroCm);
    const min = Math.min(...medidas);
    const max = Math.max(...medidas);
    if (min === max) return RADIO_MAX;
    return RADIO_MIN + ((tamano.diametroCm - min) / (max - min)) * (RADIO_MAX - RADIO_MIN);
  }

  // Manchas de queso. Salen del número de tajada, así la pizza
  // se ve irregular pero siempre igual.
  function manchasQueso(radio, desde, ancho, numero) {
    const azar = (k) => {
      const v = Math.sin(numero * 127.1 + k * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const cantidad = Math.max(5, Math.round(ancho * 9));
    let html = "";
    for (let k = 0; k < cantidad; k++) {
      const distancia = radio * (0.24 + 0.52 * Math.sqrt((k + azar(k)) / cantidad));
      const tam = 5 + 9 * azar(k + 20);
      const margen = Math.min(0.45, (tam + 5) / (distancia * ancho));
      const angulo = desde + ancho * (margen + (1 - 2 * margen) * azar(k + 40));
      const [x, y] = punto(distancia, angulo);
      const clase = k % 3 === 2 ? "tostado" : "queso-claro";
      const rx = clase === "tostado" ? tam * 0.5 : tam;
      html += `<ellipse class="${clase}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${(rx * 0.7).toFixed(1)}" transform="rotate(${Math.round(azar(k + 60) * 180)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    }
    return html;
  }

  /* Dibujos de los ingredientes (centrados en 0,0 y de unos 10 de radio).
     Cada uno tiene forma y color propios. Un ingrediente nuevo sin
     dibujo aparece como un círculo café. */
  const ICONOS = {
    "pepperoni": `<circle r="10" fill="#b3261e" stroke="#7a1812" stroke-width="1.4"/><circle cx="-3.5" cy="-2.5" r="1.7" fill="#7a1812"/><circle cx="3.2" cy="-4" r="1.4" fill="#7a1812"/><circle cx="1.5" cy="3.8" r="1.8" fill="#7a1812"/>`,
    "jamon": `<rect x="-9.5" y="-7" width="19" height="14" rx="6" fill="#f6a8ad" stroke="#c4616c" stroke-width="1.4"/><path d="M-5 -1.5q2.5 -3 5.5 -.5t4.5 0" fill="none" stroke="#fbd5d8" stroke-width="1.6" stroke-linecap="round"/>`,
    "champinones": `<rect x="-3.4" y="0" width="6.8" height="9.5" rx="2.4" fill="#efe2cc" stroke="#8f7a58" stroke-width="1.4"/><path d="M-10.5 1.5A10.5 10 0 0 1 10.5 1.5Z" fill="#efe2cc" stroke="#8f7a58" stroke-width="1.4" stroke-linejoin="round"/>`,
    "aceitunas": `<circle r="7.6" fill="none" stroke="#262a18" stroke-width="5"/>`,
    "pimiento": `<path d="M-8.5 5A10 10 0 0 1 8.5 5" fill="none" stroke="#2c8a37" stroke-width="5.2" stroke-linecap="round"/><path d="M-8.5 5A10 10 0 0 1 8.5 5" fill="none" stroke="#6cc070" stroke-width="1.4" stroke-linecap="round"/>`,
    "pina": `<path d="M-9 4L-6.5 -7Q0 -10 6.5 -7L9 4Q0 9 -9 4Z" fill="#fff08a" stroke="#a87a0c" stroke-width="1.5" stroke-linejoin="round"/><path d="M-3 -4L-2 3M2.5 -5L3.5 2" stroke="#d9a516" stroke-width="1.3" stroke-linecap="round"/>`,
    "tocino": `<path d="M-10 -3Q-5 -7 0 -3T10 -3L10 3Q5 7 0 3T-10 3Z" fill="#c8553d" stroke="#6e2618" stroke-width="1.4" stroke-linejoin="round"/><path d="M-9 0Q-4.5 -3.5 0 0T9 0" fill="none" stroke="#f2c6a8" stroke-width="1.8" stroke-linecap="round"/>`,
    "cebolla": `<circle r="7.6" fill="none" stroke="#a46bb5" stroke-width="3"/><circle r="3" fill="none" stroke="#d9b8e4" stroke-width="1.6"/>`,
    "extra-queso": `<path d="M-9 -2C-9 -8 -2 -10 3 -8.5C9 -8 11 -1 8 4C5 10 -4 10 -8 6C-11 3 -10 0 -9 -2Z" fill="#fff6cf" stroke="#e5a41a" stroke-width="1.4"/><path d="M-4.5 -2.5L3 -3.5M-3 3L4.5 2" stroke="#f1cb62" stroke-width="1.6" stroke-linecap="round"/>`,
  };
  const iconoSVG = (id) => ICONOS[id] || `<circle r="9" fill="#7a5c3a" stroke="#4d3a24" stroke-width="1.5"/>`;

  // Los ingredientes de una tajada: dos piezas de cada uno. Cada ingrediente
  // tiene sus lugares fijos, así al agregar o quitar uno los demás no se mueven.
  // "nuevos" es el conjunto de ids recién agregados (para animarlos).
  function piezasTajada(numero, ids, nuevos) {
    const tamano = tamanoActual();
    const radio = radioPizza(tamano);
    const ancho = (2 * Math.PI) / tamano.tajadas;
    const n = INGREDIENTES.length;
    let html = "";
    INGREDIENTES.forEach((ing, i) => {
      if (!ids.has(ing.id)) return;
      [i, i + n].forEach((k) => {
        const fraccion = 0.2 + 0.5 * (k / (2 * n - 1)) + (ruido(numero * 31 + k) - 0.5) * 0.03;
        const r = radio * fraccion;
        const lado = (k % 2 === 0 ? 0.32 : 0.68) + (ruido(numero * 17 + k * 5) - 0.5) * 0.08;
        const [x, y] = punto(r, (numero - 1) * ancho + ancho * lado);
        const tam = Math.min(radio * 0.06, r * ancho * 0.22);
        const giro = Math.round(ruido(numero * 53 + k * 97) * 360);
        const clase = nuevos && nuevos.has(ing.id) ? "pieza nueva" : "pieza";
        html += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="${clase}"><g transform="rotate(${giro}) scale(${(tam / 10).toFixed(3)})">${iconoSVG(ing.id)}</g></g></g>`;
      });
    });
    return html;
  }

  function nombresDe(set) { return INGREDIENTES.filter((g) => set.has(g.id)).map((g) => g.nombre); }
  function descripcionTajada(numero) { return nombresDe(estado.porTajada[numero - 1]).join(", ") || "Solo queso"; }
  function etiquetaTajada(numero) { return `Tajada ${numero} de ${totalTajadas()}: ${descripcionTajada(numero).toLowerCase()}`; }

  function dibujarTajada(numero, tamano) {
    const radio = radioPizza(tamano);
    const ancho = (2 * Math.PI) / tamano.tajadas;
    const corte = 2 / radio; // separación visible entre tajadas
    const desde = (numero - 1) * ancho + corte / 2;
    const hasta = numero * ancho - corte / 2;
    const medio = (desde + hasta) / 2;
    const [nx, ny] = punto(radio * 0.86, medio);
    const salto = 26; // cuánto se separa la tajada activa

    return `
      <g class="tajada" data-numero="${numero}" role="button" tabindex="${numero === 1 ? 0 : -1}"
         aria-pressed="false" aria-label="${esc(etiquetaTajada(numero))}"
         style="--dx:${(salto * Math.sin(medio)).toFixed(2)}px; --dy:${(-salto * Math.cos(medio)).toFixed(2)}px">
        <path class="masa" d="${sector(radio, desde, hasta)}"/>
        <path class="masa-luz" d="${arco(radio - 9, desde + 0.05, hasta - 0.05)}"/>
        <path class="salsa" d="${sector(radio - 21, desde, hasta)}"/>
        <path class="queso" d="${sectorOndulado(radio - 30, desde, hasta)}"/>
        ${manchasQueso(radio, desde, hasta - desde, numero)}
        <g class="cubierta">${piezasTajada(numero, estado.porTajada[numero - 1], null)}</g>
        <path class="velo" d="${sector(radio, desde, hasta)}"/>
        <path class="contorno" d="${sector(radio, desde, hasta)}"/>
        <g class="numero"><circle cx="${nx}" cy="${ny}" r="17"/><text x="${nx}" y="${ny}">${numero}</text></g>
      </g>`;
  }

  function dibujarPizza() {
    const tamano = tamanoActual();
    let html = `<circle class="bandeja" cx="300" cy="300" r="298"/><circle class="borde-bandeja" cx="300" cy="300" r="286"/>`;
    for (let n = 1; n <= tamano.tajadas; n++) html += dibujarTajada(n, tamano);
    $("pizza").innerHTML = html;
    $("pizza").setAttribute("aria-label", `Pizza ${tamano.nombre} de ${tamano.tajadas} tajadas`);
  }

  // Redibuja solo los ingredientes de una tajada (no la pizza entera).
  function actualizarCubierta(numero, nuevos) {
    const tajada = document.querySelector(`.tajada[data-numero="${numero}"]`);
    if (!tajada) return;
    tajada.querySelector(".cubierta").innerHTML = piezasTajada(numero, estado.porTajada[numero - 1], nuevos);
    tajada.setAttribute("aria-label", etiquetaTajada(numero));
  }

  function dibujarSelector() {
    $("opciones").innerHTML = TAMANOS.map((t) => {
      const r = 26 * (radioPizza(t) / RADIO_MAX);
      let cortes = "";
      for (let i = 0; i < t.tajadas; i++) {
        const a = (i * 2 * Math.PI) / t.tajadas;
        cortes += `<line x1="28" y1="28" x2="${28 + r * Math.sin(a)}" y2="${28 - r * Math.cos(a)}"/>`;
      }
      return `
        <label class="opcion">
          <input type="radio" name="tamano" value="${t.id}" ${t.id === estado.tamanoId ? "checked" : ""}>
          <span class="tarjeta">
            <svg class="mini" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="${r}"/>${cortes}</svg>
            <span><span class="nombre">${esc(t.nombre)}</span><span class="detalle"><span>${t.tajadas} tajadas</span> <span>${t.diametroCm} cm</span></span></span>
            <span class="precio">${formatoPrecio(t.precioBase)}</span>
          </span>
        </label>`;
    }).join("");
  }

  function actualizarSeleccion() {
    const activa = estado.tajadaActiva;
    $("pizza").classList.toggle("hay-seleccion", activa !== null);
    document.querySelectorAll(".tajada").forEach((el) => {
      const n = Number(el.dataset.numero);
      el.classList.toggle("activa", n === activa);
      el.setAttribute("aria-pressed", String(n === activa));
    });
    $("estado-principal").textContent = activa === null ? "Ninguna tajada elegida" : `Tajada ${activa} de ${totalTajadas()}`;
    $("estado-secundario").textContent = activa === null ? "Toca una tajada de la pizza para elegirla." : descripcionTajada(activa);
    $("quitar").hidden = activa === null;
  }

  // Tocar la tajada activa otra vez la desmarca.
  function elegirTajada(numero) {
    estado.tajadaActiva = estado.tajadaActiva === numero ? null : numero;
    if (estado.tajadaActiva !== null) estado.destino = "tajada";
    estado.aviso = "";
    actualizarInterfaz();
  }

  function enfocarTajada(numero) {
    document.querySelectorAll(".tajada").forEach((el) => {
      const esta = Number(el.dataset.numero) === numero;
      el.setAttribute("tabindex", esta ? "0" : "-1");
      if (esta) el.focus();
    });
  }

  /* ============================================================
     4. PIZZA: INGREDIENTES, SABORES Y MITAD Y MITAD
     ============================================================ */

  const mismosIngredientes = (a, b) => a.size === b.size && [...a].every((id) => b.has(id));
  const recetaDe = (sabor) => new Set(sabor.ingredientes.filter((id) => INGREDIENTES.some((g) => g.id === id)));

  // Tajadas a las que se aplica lo que el cliente toque en los ingredientes.
  function indicesDestino() {
    if (estado.destino === "todas") return estado.porTajada.map((_, i) => i);
    return estado.tajadaActiva === null ? [] : [estado.tajadaActiva - 1];
  }

  // Primera mitad = tajadas 1 a N/2 (lado derecho); segunda = el resto (lado izquierdo).
  function mitades() {
    const n = totalTajadas();
    const corte = Math.ceil(n / 2);
    const rango = (desde, hasta) => Array.from({ length: hasta - desde }, (_, i) => desde + i);
    return { a: rango(0, corte), b: rango(corte, n) };
  }

  // Qué sabor tienen exactamente estas tajadas: "queso", un id de sabor o "" (personalizado).
  function saborDe(indices) {
    const sets = indices.map((i) => estado.porTajada[i]);
    if (sets.every((s) => s.size === 0)) return "queso";
    const sabor = SABORES.find((s) => sets.every((set) => mismosIngredientes(set, recetaDe(s))));
    return sabor ? sabor.id : "";
  }

  function ponerReceta(receta, indices) {
    indices.forEach((i) => {
      const antes = estado.porTajada[i];
      const nuevos = new Set([...receta].filter((id) => !antes.has(id)));
      estado.porTajada[i] = new Set(receta);
      actualizarCubierta(i + 1, nuevos);
    });
    estado.aviso = "";
    actualizarInterfaz();
  }

  function ponerSabor(valor, indices) {
    const sabor = SABORES.find((s) => s.id === valor);
    ponerReceta(sabor ? recetaDe(sabor) : new Set(), indices);
  }

  // Pone el ingrediente en el destino; si ya lo tienen todas, lo quita.
  function alternarIngrediente(id) {
    const indices = indicesDestino();
    if (!indices.length) return;
    const loTienenTodas = indices.every((i) => estado.porTajada[i].has(id));
    indices.forEach((i) => {
      if (loTienenTodas) estado.porTajada[i].delete(id);
      else estado.porTajada[i].add(id);
      actualizarCubierta(i + 1, loTienenTodas ? null : new Set([id]));
    });
    estado.aviso = "";
    actualizarInterfaz();
  }

  function limpiarDestino() {
    ponerReceta(new Set(), indicesDestino());
  }

  // Cambiar de tamaño conserva lo que se pueda: cada tajada nueva copia la
  // tajada vieja que le queda en la misma posición, así las mitades se mantienen.
  function elegirTamano(id) {
    const antes = estado.porTajada;
    const habiaExtras = antes.some((set) => set.size > 0);
    const uniforme = antes.length > 0 && antes.every((set) => mismosIngredientes(set, antes[0]));
    estado.tamanoId = id;
    const n = tamanoActual().tajadas;
    estado.porTajada = Array.from({ length: n }, (_, j) => (antes.length ? new Set(antes[Math.floor((j * antes.length) / n)]) : new Set()));
    estado.aviso = habiaExtras && !uniforme ? "Cambiaste de tamaño: ajustamos los ingredientes al nuevo número de tajadas. Revisa cada una." : "";
    estado.tajadaActiva = null;
    const t = tamanoActual();
    $("nota-tamano").textContent = `${t.nombre}${t.ideal ? `: ideal para ${t.ideal}` : ""}. El precio base incluye ${D.negocio.baseIncluye}.`;
    dibujarPizza();
    actualizarInterfaz();
  }

  function reiniciarArmado() {
    estado.porTajada = Array.from({ length: tamanoActual().tajadas }, () => new Set());
    estado.tajadaActiva = null;
    estado.destino = "tajada";
    estado.aviso = "";
    dibujarPizza();
    actualizarInterfaz();
  }

  /* ---------- Dibujo de los controles ---------- */

  function dibujarSabores() {
    $("sabores").innerHTML = SABORES.map((s) => `
      <button type="button" class="sabor" data-sabor="${s.id}" aria-pressed="false">
        <span class="sabor-cab"><span class="sabor-nombre">${esc(s.nombre)}</span><span class="sabor-precio"></span></span>
        <span class="sabor-desc">${esc(s.descripcion || "")}</span>
      </button>`).join("") + `
      <button type="button" class="sabor" id="boton-mitad" aria-expanded="false" aria-controls="mitad">
        <span class="sabor-cab"><span class="sabor-nombre">Mitad y mitad</span></span>
        <span class="sabor-desc">Un sabor en cada mitad</span>
      </button>`;
    const opciones = `<option value="" disabled>Personalizado</option><option value="queso">Solo queso</option>` +
      SABORES.map((s) => `<option value="${s.id}">${esc(s.nombre)}</option>`).join("");
    $("mitad-a").innerHTML = opciones;
    $("mitad-b").innerHTML = opciones;
  }

  function dibujarIngredientes() {
    $("ings").innerHTML = INGREDIENTES.map((g) => `
      <button type="button" class="ing" data-id="${g.id}" aria-pressed="false">
        <svg class="ing-icono" viewBox="-12 -12 24 24" aria-hidden="true">${iconoSVG(g.id)}</svg>
        <span><span class="ing-nombre">${esc(g.nombre)}</span><span class="ing-detalle"></span></span>
      </button>`).join("");
  }

  const rangoTexto = (indices) => (indices.length === 1 ? `tajada ${indices[0] + 1}` : `tajadas ${indices[0] + 1} a ${indices[indices.length - 1] + 1}`);

  function actualizarSaboresYMitad() {
    const tamano = tamanoActual();
    const todas = estado.porTajada.map((_, i) => i);
    const actual = saborDe(todas);

    document.querySelectorAll(".sabor[data-sabor]").forEach((boton) => {
      const sabor = SABORES.find((s) => s.id === boton.dataset.sabor);
      const extra = [...recetaDe(sabor)].reduce((suma, id) => suma + centimos(INGREDIENTES.find((g) => g.id === id).precioTajada), 0) * tamano.tajadas;
      boton.querySelector(".sabor-precio").textContent = `+ ${formatoCentimos(extra)}`;
      boton.setAttribute("aria-pressed", String(actual === sabor.id));
    });

    const m = mitades();
    $("boton-mitad").setAttribute("aria-expanded", String(estado.mitadAbierta));
    $("boton-mitad").classList.toggle("abierto", estado.mitadAbierta);
    $("mitad").hidden = !estado.mitadAbierta;
    $("mitad-a-etiqueta").textContent = `Mitad derecha (${rangoTexto(m.a)})`;
    $("mitad-b-etiqueta").textContent = `Mitad izquierda (${rangoTexto(m.b)})`;
    $("mitad-a").value = saborDe(m.a);
    $("mitad-b").value = saborDe(m.b);
  }

  function actualizarIngredientes() {
    const indices = indicesDestino();
    const precio = calcularPrecioPizza(tamanoActual(), cubiertasActuales());

    $("destino-tajada-texto").textContent = estado.tajadaActiva === null ? "Tajada elegida" : `Tajada ${estado.tajadaActiva}`;
    document.querySelector('input[name="destino"][value="tajada"]').checked = estado.destino === "tajada";
    document.querySelector('input[name="destino"][value="todas"]').checked = estado.destino === "todas";

    document.querySelectorAll(".ing").forEach((boton) => {
      const ing = INGREDIENTES.find((g) => g.id === boton.dataset.id);
      const enDestino = indices.filter((i) => estado.porTajada[i].has(ing.id)).length;
      const linea = precio.lineas.find((l) => l.ing.id === ing.id);
      boton.disabled = indices.length === 0;
      boton.setAttribute("aria-pressed", enDestino === 0 ? "false" : enDestino === indices.length ? "true" : "mixed");
      boton.querySelector(".ing-detalle").textContent = linea
        ? `${linea.cuantas} ${linea.cuantas === 1 ? "tajada" : "tajadas"} · ${formatoCentimos(linea.subtotal)}`
        : `${formatoPrecio(ing.precioTajada)} por tajada`;
    });

    let pista;
    if (estado.aviso) pista = estado.aviso;
    else if (estado.destino === "todas") pista = `Lo que toques se pone o se quita en las ${totalTajadas()} tajadas.`;
    else if (estado.tajadaActiva === null) pista = "Toca una tajada de la pizza para elegir sus ingredientes, o cambia a «Toda la pizza».";
    else pista = `Lo que toques se pone o se quita en la tajada ${estado.tajadaActiva}.`;
    $("pista").textContent = pista;

    const hayExtras = indices.some((i) => estado.porTajada[i].size > 0);
    $("limpiar").hidden = !hayExtras;
    $("limpiar").textContent = estado.destino === "todas" ? "Quitar ingredientes de toda la pizza" : `Quitar ingredientes de la tajada ${estado.tajadaActiva}`;
  }

  /* ============================================================
     5. PRECIO DE LA PIZZA Y BARRA INFERIOR
     ============================================================ */

  // cubiertas: una lista de ids de ingredientes por cada tajada. Todo en céntimos.
  // Precio = base del tamaño (incluye salsa y mozzarella) + cada ingrediente
  // por el número de tajadas que lo llevan.
  function calcularPrecioPizza(tamano, cubiertas) {
    const base = centimos(tamano.precioBase);
    const lineas = [];
    for (const ing of INGREDIENTES) {
      const cuantas = cubiertas.filter((ids) => ids.includes(ing.id)).length;
      if (cuantas) lineas.push({ ing, cuantas, subtotal: cuantas * centimos(ing.precioTajada) });
    }
    const extras = lineas.reduce((suma, l) => suma + l.subtotal, 0);
    return { base, extras, lineas, total: base + extras };
  }

  // Los ingredientes de cada tajada, siempre en el orden de data.js.
  const cubiertasActuales = () => estado.porTajada.map((set) => INGREDIENTES.filter((g) => set.has(g.id)).map((g) => g.id));

  function actualizarBarra() {
    const tamano = tamanoActual();
    const precio = calcularPrecioPizza(tamano, cubiertasActuales());
    $("barra-titulo").textContent = `Pizza ${tamano.nombre.toLowerCase()}, ${tamano.tajadas} tajadas`;
    $("barra-detalle").textContent = precio.extras
      ? `Base ${formatoCentimos(precio.base)} + ingredientes ${formatoCentimos(precio.extras)}`
      : `Base ${formatoCentimos(precio.base)}, solo queso`;
    $("barra-total").textContent = formatoCentimos(precio.total);
    const pizzas = pedido.items.reduce((suma, i) => suma + i.cantidad, 0);
    $("ver-pedido").hidden = pizzas === 0;
    $("ver-pedido").textContent = `Ver pedido (${pizzas})`;
  }

  function actualizarInterfaz() {
    actualizarSeleccion();
    actualizarSaboresYMitad();
    actualizarIngredientes();
    actualizarBarra();
  }

  /* ============================================================
     6. EXTRAS Y BEBIDAS
     ============================================================ */

  const pedido = { items: [], extras: {}, enviado: null };
  let contadorItems = 0;

  function dibujarExtras() {
    const categorias = [...new Set(EXTRAS.map((e) => e.categoria))];
    $("extras-lista").innerHTML = categorias.map((cat) => `
      <div class="extras-grupo">
        <h3>${esc(cat)}</h3>
        <div class="extras-filas">${EXTRAS.filter((e) => e.categoria === cat).map((e) => `
          <div class="extra">
            <div class="extra-info"><span class="extra-nombre">${esc(e.nombre)}</span><span class="extra-precio">${formatoPrecio(e.precio)}</span></div>
            <div class="cantidad" role="group" aria-label="Cantidad de ${esc(e.nombre)}">
              <button type="button" data-extra="${e.id}" data-accion="menos" aria-label="Quitar uno: ${esc(e.nombre)}">−</button>
              <output data-cantidad="${e.id}">0</output>
              <button type="button" data-extra="${e.id}" data-accion="mas" aria-label="Agregar uno: ${esc(e.nombre)}">+</button>
            </div>
          </div>`).join("")}
        </div>
      </div>`).join("");
  }

  function actualizarExtras() {
    EXTRAS.forEach((e) => {
      const cantidad = pedido.extras[e.id] || 0;
      document.querySelector(`[data-cantidad="${e.id}"]`).textContent = cantidad;
      document.querySelector(`[data-extra="${e.id}"][data-accion="menos"]`).disabled = cantidad === 0;
      document.querySelector(`[data-extra="${e.id}"][data-accion="mas"]`).disabled = cantidad >= MAX_CANTIDAD;
      document.querySelector(`[data-cantidad="${e.id}"]`).closest(".extra").classList.toggle("con-cantidad", cantidad > 0);
    });
  }

  /* ============================================================
     7. PEDIDO: RESUMEN Y TOTALES
     ============================================================ */

  // Junta las tajadas que tienen lo mismo: [{ nombres, tajadas }]
  function agruparTajadas(cubiertas) {
    const grupos = new Map();
    cubiertas.forEach((ids, i) => {
      const nombres = ids.map((id) => INGREDIENTES.find((g) => g.id === id).nombre);
      const clave = nombres.join("|");
      if (!grupos.has(clave)) grupos.set(clave, { nombres, tajadas: [] });
      grupos.get(clave).tajadas.push(i + 1);
    });
    return [...grupos.values()];
  }

  // [1,2,3,6,8] -> "1-3, 6, 8"
  function rangos(numeros) {
    const partes = [];
    let inicio = numeros[0], previo = numeros[0];
    for (const n of [...numeros.slice(1), null]) {
      if (n === previo + 1) { previo = n; continue; }
      partes.push(inicio === previo ? `${inicio}` : `${inicio}-${previo}`);
      inicio = previo = n;
    }
    return partes.join(", ");
  }

  // [{ donde: "Tajadas 1-3", que: "Jamón, Piña" }, ...]
  function describirGrupos(item) {
    return item.grupos.map((g) => ({
      donde: g.tajadas.length === item.tajadas ? "Toda la pizza" : `${g.tajadas.length === 1 ? "Tajada" : "Tajadas"} ${rangos(g.tajadas)}`,
      que: g.nombres.length ? g.nombres.join(", ") : "Solo queso",
    }));
  }

  function textoPrecioUnitario(item) {
    const desglose = `base ${formatoCentimos(item.base)}${item.extras ? ` + ingredientes ${formatoCentimos(item.extras)}` : ""}`;
    return item.cantidad > 1 ? `${formatoCentimos(item.total)} c/u (${desglose})` : desglose.charAt(0).toUpperCase() + desglose.slice(1);
  }

  const entregaElegida = () => document.querySelector('input[name="entrega"]:checked').value;

  function lineasExtras() {
    return EXTRAS.filter((e) => (pedido.extras[e.id] || 0) > 0)
      .map((e) => ({ nombre: e.nombre, cantidad: pedido.extras[e.id], subtotal: pedido.extras[e.id] * centimos(e.precio) }));
  }

  function calcularTotales() {
    const pizzas = pedido.items.reduce((suma, i) => suma + i.total * i.cantidad, 0);
    const extras = lineasExtras().reduce((suma, l) => suma + l.subtotal, 0);
    const delivery = entregaElegida() === "delivery" ? centimos(D.delivery.costo) : 0;
    return { pizzas, extras, delivery, total: pizzas + extras + delivery };
  }

  function renderPedido() {
    const extras = lineasExtras();
    const vacio = pedido.items.length === 0 && extras.length === 0;
    $("resumen-vacio").hidden = !vacio;
    $("resumen-lleno").hidden = vacio;

    $("items").innerHTML = pedido.items.map((item) => `
      <li class="item">
        <div class="item-cab">
          <span class="item-nombre">Pizza ${esc(item.nombre)}, ${item.tajadas} tajadas</span>
          <span class="item-precio">${formatoCentimos(item.total * item.cantidad)}</span>
        </div>
        <ul class="item-lineas">${describirGrupos(item).map((l) => `<li><strong>${l.donde}:</strong> ${esc(l.que)}</li>`).join("")}</ul>
        <p class="item-unit">${textoPrecioUnitario(item)}</p>
        <div class="item-pie">
          <div class="cantidad" role="group" aria-label="Cantidad de esta pizza">
            <button type="button" data-uid="${item.uid}" data-accion="menos" aria-label="Quitar una" ${item.cantidad <= 1 ? "disabled" : ""}>−</button>
            <output>${item.cantidad}</output>
            <button type="button" data-uid="${item.uid}" data-accion="mas" aria-label="Agregar una" ${item.cantidad >= MAX_CANTIDAD ? "disabled" : ""}>+</button>
          </div>
          <button class="quitar-item" type="button" data-uid="${item.uid}" data-accion="quitar">Quitar</button>
        </div>
      </li>`).join("");

    $("lineas-extras").innerHTML = extras.map((l) => `<li class="fila"><span>${l.cantidad} × ${esc(l.nombre)}</span><span>${formatoCentimos(l.subtotal)}</span></li>`).join("");

    const t = calcularTotales();
    $("totales").innerHTML = [
      t.pizzas ? `<div class="fila"><dt>Pizzas</dt><dd>${formatoCentimos(t.pizzas)}</dd></div>` : "",
      t.extras ? `<div class="fila"><dt>Extras y bebidas</dt><dd>${formatoCentimos(t.extras)}</dd></div>` : "",
      entregaElegida() === "delivery" ? `<div class="fila"><dt>Delivery</dt><dd>${formatoCentimos(t.delivery)}</dd></div>` : "",
      `<div class="fila fila-total"><dt>Total a pagar</dt><dd>${formatoCentimos(t.total)}</dd></div>`,
    ].join("");

    actualizarBarra();
    actualizarVuelto();
  }

  function agregarAlPedido() {
    const tamano = tamanoActual();
    const cubiertas = cubiertasActuales();
    const precio = calcularPrecioPizza(tamano, cubiertas);
    const clave = [tamano.id, ...cubiertas.map((ids) => ids.join("+"))].join("|");
    const igual = pedido.items.find((i) => i.clave === clave);
    if (igual) {
      igual.cantidad = Math.min(MAX_CANTIDAD, igual.cantidad + 1);
    } else {
      pedido.items.push({
        uid: ++contadorItems, clave, tamanoId: tamano.id, cubiertas, nombre: tamano.nombre, tajadas: tamano.tajadas,
        base: precio.base, extras: precio.extras, total: precio.total,
        grupos: agruparTajadas(cubiertas), cantidad: 1,
      });
    }
    reiniciarArmado();
    renderPedido();
    const enlace = $("ver-pedido");
    enlace.classList.remove("pulso");
    void enlace.offsetWidth;
    enlace.classList.add("pulso");
    anunciar(`Pizza ${tamano.nombre.toLowerCase()} agregada al pedido. Ahora hay ${pedido.items.reduce((s, i) => s + i.cantidad, 0)} en total.`);
  }

  function accionItem(boton) {
    const uid = Number(boton.dataset.uid);
    const accion = boton.dataset.accion;
    const posicion = pedido.items.findIndex((i) => i.uid === uid);
    if (posicion < 0) return;
    const item = pedido.items[posicion];
    if (accion === "mas") item.cantidad = Math.min(MAX_CANTIDAD, item.cantidad + 1);
    if (accion === "menos") item.cantidad = Math.max(1, item.cantidad - 1);
    if (accion === "quitar") pedido.items.splice(posicion, 1);
    renderPedido();

    // Devuelve el foco a un botón que siga existiendo.
    let destino;
    if (accion === "quitar") {
      const siguiente = pedido.items[Math.min(posicion, pedido.items.length - 1)];
      destino = siguiente ? document.querySelector(`[data-uid="${siguiente.uid}"][data-accion="quitar"]`) : $("ir-armar");
    } else {
      destino = document.querySelector(`[data-uid="${uid}"][data-accion="${accion}"]:not(:disabled)`)
        || document.querySelector(`[data-uid="${uid}"][data-accion="${accion === "menos" ? "mas" : "menos"}"]:not(:disabled)`);
    }
    if (destino) destino.focus();
  }

  /* ============================================================
     8. FORMULARIO, PAGO Y WHATSAPP
     ============================================================ */

  function dibujarFormulario() {
    $("entrega-recojo-texto").innerHTML = `Recojo en local<small>Gratis</small>`;
    $("entrega-delivery-texto").innerHTML = `Delivery<small>+ ${formatoPrecio(D.delivery.costo)}</small>`;
    $("opciones-pago").innerHTML = D.pagos.map((p) => `
      <label><input type="radio" name="pago" value="${p.id}"><span>${esc(p.nombre)}</span></label>`).join("");
  }

  const pagoElegido = () => {
    const marcado = document.querySelector('input[name="pago"]:checked');
    return marcado ? D.pagos.find((p) => p.id === marcado.value) : null;
  };

  function actualizarPago() {
    const pago = pagoElegido();
    $("pago-detalle").hidden = !pago;
    $("bloque-efectivo").hidden = !(pago && pago.pideVuelto);
    if (pago) {
      $("pago-texto").textContent = (pago.detalle || "")
        .replace("{numero}", pago.numero || "").replace("{titular}", pago.titular || "");
    }
    actualizarVuelto();
  }

  // Monto con el que paga: acepta "100", "100.50" o "100,50".
  function leerMonto() {
    const texto = $("monto").value.trim();
    if (!texto) return { vacio: true };
    if (!/^\d+([.,]\d{1,2})?$/.test(texto)) return { error: "Escribe solo el monto, por ejemplo 100 o 100.50." };
    return { centimos: centimos(Number(texto.replace(",", "."))) };
  }

  function actualizarVuelto() {
    const pago = pagoElegido();
    const salida = $("vuelto");
    salida.textContent = "";
    if (!pago || !pago.pideVuelto) return;
    const monto = leerMonto();
    if (monto.vacio || monto.error) return;
    const total = calcularTotales().total;
    if (monto.centimos < total) salida.textContent = `Falta ${formatoCentimos(total - monto.centimos)}: el total es ${formatoCentimos(total)}.`;
    else if (monto.centimos === total) salida.textContent = "Pagas justo, no hay vuelto.";
    else salida.textContent = `Tu vuelto: ${formatoCentimos(monto.centimos - total)}`;
  }

  function leerFormulario() {
    return {
      nombre: $("nombre").value.trim(),
      telefono: $("telefono").value.trim(),
      entrega: entregaElegida(),
      direccion: $("direccion").value.trim(),
      referencia: $("referencia").value.trim(),
      pago: pagoElegido(),
      notas: $("notas").value.trim(),
    };
  }

  function validar(datos) {
    const errores = {};
    if (datos.nombre.length < 2) errores.nombre = "Escribe tu nombre.";
    const digitos = datos.telefono.replace(/\D/g, "");
    if (!datos.telefono) errores.telefono = "Escribe un teléfono para contactarte.";
    else if (/[^\d\s()+-]/.test(datos.telefono) || digitos.length < 7 || digitos.length > 15) errores.telefono = "Escribe un teléfono válido, por ejemplo 987 654 321.";
    if (datos.entrega === "delivery" && datos.direccion.length < 5) errores.direccion = "Escribe la dirección donde entregamos.";
    if (!datos.pago) errores.pago = "Elige cómo vas a pagar.";
    if (datos.pago && datos.pago.pideVuelto) {
      const monto = leerMonto();
      if (monto.error) errores.monto = monto.error;
      else if (monto.centimos !== undefined && monto.centimos < calcularTotales().total) errores.monto = `El monto no alcanza: el total es ${formatoCentimos(calcularTotales().total)}.`;
    }
    return errores;
  }

  const CAMPOS = ["nombre", "telefono", "direccion", "pago", "monto"];

  function mostrarErrores(errores) {
    CAMPOS.forEach((campo) => {
      const mensaje = $(`error-${campo}`);
      mensaje.hidden = !errores[campo];
      mensaje.textContent = errores[campo] || "";
      const entrada = $(campo);
      if (entrada) {
        if (errores[campo]) entrada.setAttribute("aria-invalid", "true");
        else entrada.removeAttribute("aria-invalid");
      }
    });
  }

  /* ---------- Mensaje de WhatsApp ---------- */

  function numeroDePedido() {
    const ahora = new Date();
    const dos = (n) => String(n).padStart(2, "0");
    return `DP-${String(ahora.getFullYear()).slice(2)}${dos(ahora.getMonth() + 1)}${dos(ahora.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  function construirMensaje(o) {
    const d = o.datos;
    const t = o.totales;
    const fecha = new Date().toLocaleString("es-PE", { timeZone: D.negocio.zonaHoraria, dateStyle: "short", timeStyle: "short" });
    const L = [];

    L.push(`*Nuevo pedido - ${D.negocio.nombre}*`);
    L.push(`${o.registrado ? "Pedido #" : "N.º "}${o.numero} (${fecha})`);
    L.push("");
    L.push(`*Cliente:* ${d.nombre}`);
    L.push(`*Teléfono:* ${d.telefono}`);
    if (d.entrega === "delivery") {
      L.push(`*Entrega:* Delivery`);
      L.push(`*Dirección:* ${d.direccion}`);
      if (d.referencia) L.push(`*Referencia:* ${d.referencia}`);
    } else {
      L.push(`*Entrega:* Recojo en local`);
    }

    let pago = d.pago.nombre;
    if (d.pago.pideVuelto && o.monto !== null) {
      pago += o.monto === t.total ? " - paga justo" : ` - paga con ${formatoCentimos(o.monto)} (vuelto ${formatoCentimos(o.monto - t.total)})`;
    }
    L.push(`*Pago:* ${pago}`);

    L.push("");
    L.push("*PIZZAS*");
    o.items.forEach((item, i) => {
      L.push(`${i + 1}. Pizza ${item.nombre} (${item.tajadas} tajadas)${item.cantidad > 1 ? ` x${item.cantidad}` : ""}`);
      describirGrupos(item).forEach((l) => L.push(`   - ${l.donde}: ${l.que}`));
      L.push(`   Precio: ${item.cantidad > 1 ? `${formatoCentimos(item.total)} c/u = ${formatoCentimos(item.total * item.cantidad)}` : formatoCentimos(item.total)}`);
    });
    L.push("_Las tajadas se numeran desde arriba, hacia la derecha, en sentido del reloj._");

    if (o.extras.length) {
      L.push("");
      L.push("*EXTRAS Y BEBIDAS*");
      o.extras.forEach((e) => L.push(`- ${e.cantidad} x ${e.nombre} (${formatoCentimos(e.subtotal)})`));
    }

    if (d.notas) {
      L.push("");
      L.push(`*Notas:* ${d.notas}`);
    }

    L.push("");
    if (t.pizzas) L.push(`Pizzas: ${formatoCentimos(t.pizzas)}`);
    if (t.extras) L.push(`Extras y bebidas: ${formatoCentimos(t.extras)}`);
    if (t.delivery) L.push(`Delivery: ${formatoCentimos(t.delivery)}`);
    L.push(`*TOTAL A PAGAR: ${formatoCentimos(t.total)}*`);
    return L.join("\n");
  }

  const enlaceWhatsApp = (mensaje) => `https://wa.me/${D.negocio.whatsapp}?text=${encodeURIComponent(mensaje)}`;

  let enviando = false;

  async function enviarPedido() {
    if (enviando) return;
    const datos = leerFormulario();
    const errores = validar(datos);
    mostrarErrores(errores);

    const aviso = $("error-pedido");
    let problema = "";
    if (!estadoDelLocal().abierto && !D.negocio.aceptaPedidosCerrado) problema = "Don Pizzas está cerrado y no recibe pedidos fuera de horario.";
    else if (pedido.items.length === 0) problema = "Tu pedido no tiene pizzas. Arma una y toca «Agregar al pedido».";
    aviso.hidden = !problema;
    aviso.textContent = problema;
    if (problema) { aviso.focus(); return; }

    const primero = CAMPOS.find((campo) => errores[campo]);
    if (primero) { (primero === "pago" ? document.querySelector('input[name="pago"]') : $(primero)).focus(); return; }

    const monto = datos.pago.pideVuelto ? leerMonto() : {};
    const orden = {
      numero: numeroDePedido(), datos, registrado: false,
      items: pedido.items.map((i) => ({ ...i })), extras: lineasExtras(),
      totales: calcularTotales(), monto: monto.centimos !== undefined ? monto.centimos : null,
    };

    // Con base de datos: primero se registra el pedido para obtener su código (#DP-1001).
    // La ventana se abre ya, antes de esperar al servidor, para que el navegador no la bloquee.
    let ventana = null;
    if (DP_API.modo() === "bd") {
      ventana = window.open("", "_blank");
      const boton = $("formulario").querySelector('button[type="submit"]');
      const textoBoton = boton.textContent;
      enviando = true;
      boton.disabled = true;
      boton.textContent = "Registrando tu pedido…";
      try {
        const r = await DP_API.crearPedido({
          cliente: { nombre: datos.nombre, telefono: datos.telefono },
          entrega: { tipo: datos.entrega, direccion: datos.direccion, referencia: datos.referencia },
          pago: { id: datos.pago.id, pagaCon: orden.monto },
          notas: datos.notas,
          items: orden.items.map((i) => ({ tamanoId: i.tamanoId, cantidad: i.cantidad, tajadas: i.cubiertas })),
          extras: Object.entries(pedido.extras).filter(([, c]) => c > 0).map(([id, cantidad]) => ({ id, cantidad })),
          totalEsperado: orden.totales.total,
          mensaje: construirMensaje({ ...orden, numero: "{CODIGO}", registrado: true }),
        });
        orden.numero = r.codigo;
        orden.registrado = true;
      } catch (e) {
        if (!e.sinConexion) {
          // El servidor rechazó el pedido (precios cambiados, dato inválido...): no se envía.
          if (ventana) ventana.close();
          aviso.hidden = false;
          aviso.textContent = e.message;
          aviso.focus();
          return;
        }
        // Sin base de datos: el pedido sigue por WhatsApp como antes, sin seguimiento.
      } finally {
        enviando = false;
        boton.disabled = false;
        boton.textContent = textoBoton;
      }
    }

    orden.mensaje = construirMensaje(orden);
    orden.enlace = enlaceWhatsApp(orden.mensaje);
    pedido.enviado = orden;
    guardarEnHistorial(orden);

    if (ventana) {
      try { ventana.opener = null; ventana.location.href = orden.enlace; } catch { window.open(orden.enlace, "_blank", "noopener"); }
    } else {
      window.open(orden.enlace, "_blank", "noopener");
    }
    mostrarEnviado(orden);
  }

  // Deja el pedido en el historial del panel (solo en este navegador).
  function guardarEnHistorial(orden) {
    try {
      DP_ALMACEN.guardarPedido({
        numero: orden.numero, fecha: new Date().toISOString(),
        nombre: orden.datos.nombre, telefono: orden.datos.telefono,
        entrega: orden.datos.entrega, pago: orden.datos.pago.nombre,
        total: orden.totales.total, mensaje: orden.mensaje,
      });
    } catch { /* el historial es opcional: el pedido sigue su camino por WhatsApp */ }
  }

  function mostrarEnviado(orden) {
    const esYape = !!orden.datos.pago.numero;
    $("enviado").innerHTML = `
      <div class="panel enviado-panel">
        <h3>Falta un paso: envía el mensaje en WhatsApp</h3>
        <p>Abrimos WhatsApp con tu pedido ya escrito. <strong>Toca «Enviar» en WhatsApp</strong> para que Don Pizzas lo reciba.${esYape ? " Recuerda mandar también la captura de tu pago." : ""}</p>
        ${orden.registrado ? `
        <div class="seguir-aviso">
          <p>Tu pedido <strong>#${esc(orden.numero)}</strong> ya quedó registrado. Puedes ver cómo avanza en cocina.</p>
          <a class="boton" href="?pedido=${encodeURIComponent(orden.numero)}" data-enviado="seguir">Seguir mi pedido</a>
        </div>` : ""}
        <pre class="mensaje" tabindex="0" aria-label="Mensaje del pedido">${esc(orden.mensaje)}</pre>
        <div class="acciones">
          <a class="boton boton-verde" href="${esc(orden.enlace)}" target="_blank" rel="noopener">Abrir WhatsApp</a>
          <button class="boton boton-borde" type="button" data-enviado="copiar">Copiar mensaje</button>
          <button class="boton boton-borde" type="button" data-enviado="otro">Hacer otro pedido</button>
        </div>
      </div>`;
    $("pedido-cuerpo").hidden = true;
    $("enviado").hidden = false;
    $("pedido-titulo").textContent = "Pedido listo para enviar";
    $("pedido-titulo").focus({ preventScroll: true });
    irA($("pedido"));
  }

  async function copiarMensaje() {
    const texto = pedido.enviado.mensaje;
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const auxiliar = document.createElement("textarea");
      auxiliar.value = texto;
      document.body.appendChild(auxiliar);
      auxiliar.select();
      document.execCommand("copy");
      auxiliar.remove();
    }
    anunciar("Mensaje copiado.");
    const boton = document.querySelector('[data-enviado="copiar"]');
    boton.textContent = "Mensaje copiado";
    setTimeout(() => { boton.textContent = "Copiar mensaje"; }, 2500);
  }

  function nuevoPedido() {
    pedido.items = [];
    pedido.extras = {};
    pedido.enviado = null;
    $("formulario").reset();
    $("bloque-delivery").hidden = true;
    $("pago-detalle").hidden = true;
    mostrarErrores({});
    $("error-pedido").hidden = true;
    $("enviado").hidden = true;
    $("enviado").innerHTML = "";
    $("pedido-cuerpo").hidden = false;
    $("pedido-titulo").textContent = "Tu pedido";
    actualizarExtras();
    renderPedido();
    reiniciarArmado();
    $("titulo-principal").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: sinMovimiento() ? "auto" : "smooth" });
  }

  /* ============================================================
     9. EVENTOS E INICIO
     ============================================================ */

  $("opciones").addEventListener("change", (e) => elegirTamano(e.target.value));

  $("pizza").addEventListener("click", (e) => {
    const tajada = e.target.closest(".tajada");
    if (tajada) elegirTajada(Number(tajada.dataset.numero));
  });

  // Teclado: flechas para moverse, Enter o espacio para elegir.
  $("pizza").addEventListener("keydown", (e) => {
    const tajada = e.target.closest(".tajada");
    if (!tajada) return;
    const numero = Number(tajada.dataset.numero);
    const total = totalTajadas();
    if (e.key === "Enter" || e.key === " ") elegirTajada(numero);
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") enfocarTajada((numero % total) + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") enfocarTajada(((numero - 2 + total) % total) + 1);
    else return;
    e.preventDefault();
  });

  $("quitar").addEventListener("click", () => {
    const numero = estado.tajadaActiva;
    estado.tajadaActiva = null;
    actualizarInterfaz();
    enfocarTajada(numero);
  });

  document.querySelectorAll('input[name="destino"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      estado.destino = e.target.value;
      estado.aviso = "";
      actualizarInterfaz();
    });
  });

  // Sabores clásicos: tocar uno lo pone en toda la pizza; tocarlo de nuevo la deja solo con queso.
  $("sabores").addEventListener("click", (e) => {
    const boton = e.target.closest(".sabor");
    if (!boton) return;
    if (boton.id === "boton-mitad") {
      estado.mitadAbierta = !estado.mitadAbierta;
      actualizarSaboresYMitad();
      return;
    }
    const todas = estado.porTajada.map((_, i) => i);
    ponerSabor(saborDe(todas) === boton.dataset.sabor ? "queso" : boton.dataset.sabor, todas);
  });

  $("mitad-a").addEventListener("change", (e) => ponerSabor(e.target.value, mitades().a));
  $("mitad-b").addEventListener("change", (e) => ponerSabor(e.target.value, mitades().b));

  $("ings").addEventListener("click", (e) => {
    const boton = e.target.closest(".ing");
    if (boton && !boton.disabled) alternarIngrediente(boton.dataset.id);
  });

  $("limpiar").addEventListener("click", () => {
    limpiarDestino();
    $("ings").querySelector(".ing:not(:disabled)")?.focus();
  });

  $("agregar").addEventListener("click", agregarAlPedido);

  $("extras-lista").addEventListener("click", (e) => {
    const boton = e.target.closest("button[data-extra]");
    if (!boton) return;
    const id = boton.dataset.extra;
    const actual = pedido.extras[id] || 0;
    pedido.extras[id] = boton.dataset.accion === "mas" ? Math.min(MAX_CANTIDAD, actual + 1) : Math.max(0, actual - 1);
    actualizarExtras();
    renderPedido();
    // Si el botón quedó desactivado, el foco pasa al otro botón del mismo extra.
    const otro = document.querySelector(`[data-extra="${id}"][data-accion="${boton.dataset.accion === "mas" ? "menos" : "mas"}"]`);
    if (boton.disabled && otro && !otro.disabled) otro.focus();
  });

  $("items").addEventListener("click", (e) => {
    const boton = e.target.closest("button[data-accion]");
    if (boton) accionItem(boton);
  });

  document.querySelectorAll('input[name="entrega"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      $("bloque-delivery").hidden = entregaElegida() !== "delivery";
      renderPedido();
    });
  });

  $("opciones-pago").addEventListener("change", () => {
    $("error-pago").hidden = true;
    actualizarPago();
  });

  ["nombre", "telefono", "direccion", "monto"].forEach((campo) => {
    $(campo).addEventListener("input", () => {
      $(`error-${campo}`).hidden = true;
      $(campo).removeAttribute("aria-invalid");
      if (campo === "monto") actualizarVuelto();
    });
  });

  $("formulario").addEventListener("submit", (e) => {
    e.preventDefault();
    enviarPedido();
  });

  $("enviado").addEventListener("click", (e) => {
    const seguir = e.target.closest('[data-enviado="seguir"]');
    if (seguir && window.DP_SEGUIMIENTO) {
      e.preventDefault();
      DP_SEGUIMIENTO.abrir(pedido.enviado.numero);
      return;
    }
    const boton = e.target.closest("button[data-enviado]");
    if (!boton) return;
    if (boton.dataset.enviado === "copiar") copiarMensaje();
    else nuevoPedido();
  });

  /* ---------- Inicio ---------- */
  document.title = D.negocio.nombre;
  $("logo").textContent = D.negocio.nombre;
  dibujarSelector();
  dibujarSabores();
  dibujarIngredientes();
  dibujarExtras();
  dibujarFormulario();
  elegirTamano(estado.tamanoId);
  actualizarExtras();
  renderPedido();
  dibujarPie();
  actualizarLocal();
  setInterval(actualizarLocal, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { actualizarLocal(); dibujarPie(); } });
});
