# Don Pizzas

Web de pedidos de la pizzería Don Pizzas: el cliente arma su pizza por tajadas y envía el pedido por WhatsApp. HTML, CSS y JavaScript puros en el navegador, más funciones serverless de Vercel (`/api`) conectadas a PostgreSQL.

## Archivos
- `index.html`, `styles.css`, `app.js`: la web de pedidos.
- `seguimiento.js`: ventana de seguimiento del pedido (`index.html?pedido=DP-1001`).
- `data.js`: datos del negocio. Con base de datos es solo el respaldo que se usa si la base no responde.
- `api.js`: conexión del navegador con `/api`. No contiene contraseñas.
- `admin.html`, `admin.js`, `almacen.js`: panel de administración (`/admin.html`).
- `cocina.html`, `cocina.js`: pantalla de cocina (`/cocina.html`).
- `api/`: funciones serverless (`/api/menu`, `/api/pedidos`, `/api/admin/pedidos`, `/api/admin/catalogo`).
- `schema.sql`: tablas y datos iniciales para PostgreSQL (se ejecuta en pgAdmin 4).
- `dev/servidor-local.js`: servidor de prueba para tu PC si no quieres usar `vercel dev`.

## Variables de entorno
Copia `.env.example` como `.env` y completa:
- `DATABASE_URL`: conexión a PostgreSQL. Con `localhost` se conecta sin SSL; con una URL en la nube usa SSL.
- `ADMIN_PASSWORD`: contraseña del panel y de la cocina.

El archivo `.env` no se sube a GitHub. En Vercel se configuran en *Settings > Environment Variables*.

## Probar en tu PC
1. En pgAdmin 4, abre el Query Tool sobre la base `donpizzas`, pega `schema.sql` y ejecútalo con F5.
2. `npm install`
3. `npx vercel dev` (pide iniciar sesión en Vercel la primera vez), o bien `npm run local` sin cuenta de Vercel.
4. Abre `http://localhost:3000`, `/admin.html` y `/cocina.html`.

## Sin base de datos
Si `/api` no responde (o abres `index.html` con doble clic), la web usa `data.js` y el panel vuelve al modo de la Etapa 3 (todo guardado en el navegador).
