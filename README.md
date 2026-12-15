# Don Pizzas

Web de pedidos de la pizzería Don Pizzas: el cliente arma su pizza por tajadas y envía el pedido por WhatsApp. HTML, CSS y JavaScript puros, sin servidor.

## Archivos
- `index.html`, `styles.css`, `app.js`: la web de pedidos.
- `data.js`: toda la configuración del negocio (precios, tamaños, ingredientes, sabores, extras, horarios, delivery, WhatsApp).
- `almacen.js`, `admin.html`, `admin.js`: panel de administración (`/admin.html`).

## Panel de administración
Entra a `/admin.html`. La contraseña inicial está en `data.js` (`admin.claveInicial`); cámbiala desde el panel, en Seguridad.

Los cambios y el historial de pedidos se guardan en el navegador donde se hacen (localStorage). Para que los cambios lleguen a todos los clientes, usa Seguridad > "Copiar código para data.js" y reemplaza el contenido de `data.js` en este repositorio.

## Publicar
Es un sitio estático: en Vercel basta importar el repositorio, sin framework ni comando de compilación.
