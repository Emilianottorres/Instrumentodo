/**
 * InstrumenTodo - Servidor Principal
 * Tienda virtual de instrumentos industriales
 * 
 * Construido con módulos nativos de Node.js (sin dependencias externas)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Router, parseBody, parseQuery, sendJSON } = require('./router');
const { authenticateToken } = require('./auth');

// Inicializar base de datos (esto crea las tablas y datos de ejemplo)
require('./database');

// Crear router
const router = new Router();

// Registrar rutas de la API
require('./routes/auth.routes')(router);
require('./routes/productos.routes')(router);
require('./routes/pedidos.routes')(router);

// MIME types para archivos estáticos
const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

// Directorio de archivos estáticos
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

/**
 * Servir archivos estáticos
 */
function serveStatic(req, res) {
  let filePath = path.join(PUBLIC_DIR, req.url === '/' ? '/index.html' : req.url.split('?')[0]);
  
  // Seguridad: prevenir path traversal
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Si no se encuentra el archivo, servir index.html (SPA fallback)
      if (err.code === 'ENOENT') {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (err2, indexData) => {
          if (err2) {
            res.writeHead(404);
            res.end('Not Found');
          } else {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(indexData);
          }
        });
      } else {
        res.writeHead(500);
        res.end('Internal Server Error');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(data);
    }
  });
}

/**
 * Servidor HTTP principal
 */
const server = http.createServer(async (req, res) => {
  // CORS para preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return;
  }

  // Si es una ruta de API, procesarla con el router
  if (req.url.startsWith('/api/')) {
    try {
      const match = router.match(req.method, req.url);
      
      if (!match) {
        sendJSON(res, 404, { error: 'Ruta no encontrada' });
        return;
      }

      // Parsear body y query
      const body = await parseBody(req);
      const query = parseQuery(req.url);

      // Autenticación (no bloquea, solo agrega user si existe token)
      const user = authenticateToken(req);

      // Construir objeto request
      const request = {
        method: req.method,
        url: req.url,
        headers: req.headers,
        params: match.params,
        query,
        body,
        user
      };

      // Ejecutar handler
      const result = await match.handler(request);
      sendJSON(res, result.status, result.data);

    } catch (error) {
      console.error('Error en API:', error);
      sendJSON(res, 500, { error: 'Error interno del servidor' });
    }
  } else {
    // Servir archivos estáticos
    serveStatic(req, res);
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║           InstrumenTodo v1.0                     ║
║    Tienda de Instrumentos Industriales           ║
╠══════════════════════════════════════════════════╣
║  Servidor: http://localhost:${PORT}                 ║
║  API:      http://localhost:${PORT}/api             ║
╠══════════════════════════════════════════════════╣
║  Admin:    admin@instrumentodo.com / admin123    ║
╚══════════════════════════════════════════════════╝
  `);
});
