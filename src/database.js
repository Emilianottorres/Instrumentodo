/**
 * InstrumenTodo - Módulo de Base de Datos
 * Utiliza SQLite nativo de Node.js v22+
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data', 'instrumentodo.db');

// Asegurar que el directorio data exista
const fs = require('fs');
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

// Habilitar WAL mode para mejor rendimiento
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

// Crear tablas
db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    rol TEXT NOT NULL DEFAULT 'usuario' CHECK(rol IN ('usuario', 'admin')),
    telefono TEXT,
    direccion TEXT,
    ciudad TEXT,
    fecha_registro TEXT DEFAULT (datetime('now')),
    activo INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS categorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    descripcion TEXT
  );

  CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    precio REAL NOT NULL CHECK(precio > 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
    categoria_id INTEGER,
    marca TEXT,
    modelo TEXT,
    imagen_url TEXT,
    activo INTEGER DEFAULT 1,
    fecha_creacion TEXT DEFAULT (datetime('now')),
    fecha_actualizacion TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (categoria_id) REFERENCES categorias(id)
  );

  CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL,
    total REAL NOT NULL,
    estado TEXT NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente', 'confirmado', 'procesando', 'enviado', 'entregado', 'cancelado')),
    direccion_envio TEXT NOT NULL,
    ciudad_envio TEXT NOT NULL,
    telefono_contacto TEXT,
    notas TEXT,
    fecha_pedido TEXT DEFAULT (datetime('now')),
    fecha_actualizacion TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
  );

  CREATE TABLE IF NOT EXISTS detalle_pedido (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER NOT NULL,
    producto_id INTEGER NOT NULL,
    cantidad INTEGER NOT NULL CHECK(cantidad > 0),
    precio_unitario REAL NOT NULL,
    subtotal REAL NOT NULL,
    FOREIGN KEY (pedido_id) REFERENCES pedidos(id),
    FOREIGN KEY (producto_id) REFERENCES productos(id)
  );

  CREATE TABLE IF NOT EXISTS seguimiento_envio (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER NOT NULL,
    estado TEXT NOT NULL,
    descripcion TEXT,
    ubicacion TEXT,
    fecha TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (pedido_id) REFERENCES pedidos(id)
  );
`);

// Insertar categorías por defecto si no existen
const countCat = db.prepare('SELECT COUNT(*) as total FROM categorias').get();
if (countCat.total === 0) {
  const insertCat = db.prepare('INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)');
  const categorias = [
    ['Medición y Control', 'Instrumentos de medición y control industrial'],
    ['Válvulas y Actuadores', 'Válvulas industriales y actuadores de control'],
    ['Sensores y Transmisores', 'Sensores de presión, temperatura y nivel'],
    ['Automatización', 'Equipos de automatización y PLCs'],
    ['Calibración', 'Instrumentos y equipos de calibración'],
    ['Seguridad Industrial', 'Equipos de protección y seguridad']
  ];
  categorias.forEach(([nombre, descripcion]) => insertCat.run(nombre, descripcion));
}

// Insertar productos de ejemplo si no existen
const countProd = db.prepare('SELECT COUNT(*) as total FROM productos').get();
if (countProd.total === 0) {
  const insertProd = db.prepare(`
    INSERT INTO productos (nombre, descripcion, precio, stock, categoria_id, marca, modelo, imagen_url) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const productos = [
    ['Manómetro Digital de Presión', 'Manómetro digital de alta precisión para medición de presión industrial, rango 0-600 bar', 285.99, 45, 1, 'WIKA', 'CPG1500', '/img/manometro.svg'],
    ['Válvula de Control Neumática', 'Válvula de control proporcional con actuador neumático de doble efecto', 1250.00, 12, 2, 'Fisher', 'V250', '/img/valvula.svg'],
    ['Sensor de Temperatura PT100', 'Sensor RTD PT100 clase A para medición de temperatura industrial -200°C a 850°C', 95.50, 120, 3, 'Endress+Hauser', 'TR10', '/img/sensor-temp.svg'],
    ['PLC Compacto Industrial', 'Controlador lógico programable compacto con 24 E/S digitales y 8 analógicas', 2850.00, 8, 4, 'Siemens', 'S7-1200', '/img/plc.svg'],
    ['Calibrador de Presión Portátil', 'Calibrador de presión portátil de alta precisión ±0.025% con bomba integrada', 3200.00, 5, 5, 'Fluke', '721', '/img/calibrador.svg'],
    ['Transmisor de Nivel Radar', 'Transmisor de nivel por radar de onda guiada para líquidos y sólidos', 1800.00, 15, 3, 'VEGA', 'VEGAFLEX 81', '/img/transmisor.svg'],
    ['Detector de Gas Portátil', 'Detector multigas portátil para H2S, CO, O2 y LEL con certificación ATEX', 890.00, 25, 6, 'Dräger', 'X-am 5000', '/img/detector.svg'],
    ['Caudalímetro Electromagnético', 'Caudalímetro electromagnético DN50 para fluidos conductivos', 2100.00, 10, 1, 'ABB', 'ProcessMaster FEP300', '/img/caudalimetro.svg'],
    ['Variador de Frecuencia', 'Variador de frecuencia trifásico 5HP para motores de inducción', 750.00, 20, 4, 'ABB', 'ACS580', '/img/variador.svg'],
    ['Termógrafo Industrial', 'Cámara termográfica industrial con resolución 320x240 y rango -20°C a 1200°C', 5500.00, 3, 5, 'FLIR', 'E96', '/img/termografo.svg']
  ];
  productos.forEach(p => insertProd.run(...p));
}

// Insertar un admin por defecto si no hay usuarios
const countUsers = db.prepare('SELECT COUNT(*) as total FROM usuarios').get();
if (countUsers.total === 0) {
  const crypto = require('crypto');
  // Password: admin123
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync('admin123', salt, 64).toString('hex');
  const passwordHash = `${salt}:${hash}`;
  
  db.prepare(`
    INSERT INTO usuarios (nombre, email, password_hash, rol, telefono, direccion, ciudad)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('Administrador', 'admin@instrumentodo.com', passwordHash, 'admin', '+54 11 1234-5678', 'Av. Industrial 1234', 'Buenos Aires');
}

module.exports = db;
