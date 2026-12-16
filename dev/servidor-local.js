/* ============================================================
   Servidor de prueba SIN cuenta de Vercel (plan B de "vercel dev").
   Uso:  npm run local   (lee el archivo .env)
   Abre: http://localhost:3000
   Sirve los archivos de la web y las funciones de /api igual que
   Vercel. No se publica: solo es para tu PC.
   ============================================================ */
const http = require("http");
const fs = require("fs");
const path = require("path");

const RAIZ = path.resolve(__dirname, "..");
const PUERTO = Number(process.env.PORT) || 3000;
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".mp3": "audio/mpeg" };
const PROHIBIDO = /^\/(api|dev|node_modules|\.env|\.git|\.vercel)(\/|$)/;

http.createServer(async (req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, "http://local").pathname);

  if (ruta.startsWith("/api/")) {
    const archivo = path.join(RAIZ, path.normalize(ruta).replace(/\/+$/, "") + ".js");
    if (!archivo.startsWith(path.join(RAIZ, "api")) || /\/_/.test(ruta) || !fs.existsSync(archivo)) {
      res.writeHead(404, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: false, error: "Ruta no encontrada." }));
    }
    return require(archivo)(req, res);
  }

  if (PROHIBIDO.test(ruta)) { res.writeHead(404); return res.end("No encontrado"); }
  let archivo = path.join(RAIZ, path.normalize(ruta === "/" ? "/index.html" : ruta));
  if (!archivo.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
  fs.readFile(archivo, (err, datos) => {
    if (err) { res.writeHead(404); return res.end("No encontrado"); }
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(archivo)] || "application/octet-stream" });
    res.end(datos);
  });
}).listen(PUERTO, () => {
  console.log(`Don Pizzas en http://localhost:${PUERTO}`);
  console.log(`  Panel:  http://localhost:${PUERTO}/admin.html`);
  console.log(`  Cocina: http://localhost:${PUERTO}/cocina.html`);
  if (!process.env.DATABASE_URL) console.log("  Ojo: falta DATABASE_URL en .env, la web usará data.js.");
});
