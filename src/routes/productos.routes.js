/**
 * InstrumenTodo - Rutas de Productos (CRUD completo + Gestión de Stock)
 */
const db = require('../database');

function registerProductRoutes(router) {

  // GET /api/productos - Listar productos (público, con filtros)
  router.get('/api/productos', async (req) => {
    const { categoria, buscar, min_precio, max_precio, orden, pagina, limite } = req.query;
    
    let sql = `SELECT p.*, c.nombre as categoria_nombre FROM productos p 
               LEFT JOIN categorias c ON p.categoria_id = c.id WHERE p.activo = 1`;
    const params = [];

    if (categoria) {
      sql += ' AND p.categoria_id = ?';
      params.push(categoria);
    }

    if (buscar) {
      sql += ' AND (p.nombre LIKE ? OR p.descripcion LIKE ? OR p.marca LIKE ?)';
      const term = `%${buscar}%`;
      params.push(term, term, term);
    }

    if (min_precio) {
      sql += ' AND p.precio >= ?';
      params.push(parseFloat(min_precio));
    }

    if (max_precio) {
      sql += ' AND p.precio <= ?';
      params.push(parseFloat(max_precio));
    }

    // Ordenamiento
    switch (orden) {
      case 'precio_asc': sql += ' ORDER BY p.precio ASC'; break;
      case 'precio_desc': sql += ' ORDER BY p.precio DESC'; break;
      case 'nombre': sql += ' ORDER BY p.nombre ASC'; break;
      case 'nuevo': sql += ' ORDER BY p.fecha_creacion DESC'; break;
      default: sql += ' ORDER BY p.id DESC';
    }

    // Paginación
    const pag = parseInt(pagina) || 1;
    const lim = Math.min(parseInt(limite) || 20, 100);
    const offset = (pag - 1) * lim;
    sql += ` LIMIT ${lim} OFFSET ${offset}`;

    const productos = db.prepare(sql).all(...params);

    // Total para paginación
    let countSql = `SELECT COUNT(*) as total FROM productos p WHERE p.activo = 1`;
    const countParams = [];
    if (categoria) { countSql += ' AND p.categoria_id = ?'; countParams.push(categoria); }
    if (buscar) {
      countSql += ' AND (p.nombre LIKE ? OR p.descripcion LIKE ? OR p.marca LIKE ?)';
      const term = `%${buscar}%`;
      countParams.push(term, term, term);
    }
    const { total } = db.prepare(countSql).get(...countParams);

    return {
      status: 200,
      data: {
        productos,
        paginacion: {
          pagina: pag,
          limite: lim,
          total,
          paginas: Math.ceil(total / lim)
        }
      }
    };
  });

  // GET /api/productos/:id - Obtener producto por ID
  router.get('/api/productos/:id', async (req) => {
    const { id } = req.params;
    const producto = db.prepare(`
      SELECT p.*, c.nombre as categoria_nombre FROM productos p 
      LEFT JOIN categorias c ON p.categoria_id = c.id 
      WHERE p.id = ?
    `).get(id);

    if (!producto) {
      return { status: 404, data: { error: 'Producto no encontrado' } };
    }

    return { status: 200, data: { producto } };
  });

  // POST /api/productos - Crear producto (solo admin)
  router.post('/api/productos', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado. Se requiere rol de administrador.' } };
    }

    const { nombre, descripcion, precio, stock, categoria_id, marca, modelo, imagen_url } = req.body;

    if (!nombre || !precio) {
      return { status: 400, data: { error: 'Nombre y precio son obligatorios' } };
    }

    if (precio <= 0) {
      return { status: 400, data: { error: 'El precio debe ser mayor a 0' } };
    }

    const result = db.prepare(`
      INSERT INTO productos (nombre, descripcion, precio, stock, categoria_id, marca, modelo, imagen_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(nombre, descripcion || null, precio, stock || 0, categoria_id || null, marca || null, modelo || null, imagen_url || null);

    const producto = db.prepare('SELECT * FROM productos WHERE id = ?').get(result.lastInsertRowid);

    return { status: 201, data: { mensaje: 'Producto creado exitosamente', producto } };
  });

  // PUT /api/productos/:id - Actualizar producto (solo admin)
  router.put('/api/productos/:id', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { id } = req.params;
    const { nombre, descripcion, precio, stock, categoria_id, marca, modelo, imagen_url, activo } = req.body;

    const existing = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
    if (!existing) {
      return { status: 404, data: { error: 'Producto no encontrado' } };
    }

    db.prepare(`
      UPDATE productos SET 
        nombre = COALESCE(?, nombre),
        descripcion = COALESCE(?, descripcion),
        precio = COALESCE(?, precio),
        stock = COALESCE(?, stock),
        categoria_id = COALESCE(?, categoria_id),
        marca = COALESCE(?, marca),
        modelo = COALESCE(?, modelo),
        imagen_url = COALESCE(?, imagen_url),
        activo = COALESCE(?, activo),
        fecha_actualizacion = datetime('now')
      WHERE id = ?
    `).run(
      nombre || null, descripcion !== undefined ? descripcion : null,
      precio || null, stock !== undefined ? stock : null,
      categoria_id || null, marca || null, modelo || null,
      imagen_url || null, activo !== undefined ? activo : null, id
    );

    const updated = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
    return { status: 200, data: { mensaje: 'Producto actualizado', producto: updated } };
  });

  // DELETE /api/productos/:id - Eliminar producto (soft delete, solo admin)
  router.delete('/api/productos/:id', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
    if (!existing) {
      return { status: 404, data: { error: 'Producto no encontrado' } };
    }

    db.prepare('UPDATE productos SET activo = 0, fecha_actualizacion = datetime(\'now\') WHERE id = ?').run(id);
    return { status: 200, data: { mensaje: 'Producto eliminado' } };
  });

  // PUT /api/productos/:id/stock - Actualizar stock (admin)
  router.put('/api/productos/:id/stock', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { id } = req.params;
    const { cantidad, operacion } = req.body; // operacion: 'agregar' o 'establecer'

    if (cantidad === undefined || cantidad < 0) {
      return { status: 400, data: { error: 'Cantidad inválida' } };
    }

    const producto = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
    if (!producto) {
      return { status: 404, data: { error: 'Producto no encontrado' } };
    }

    if (operacion === 'agregar') {
      db.prepare('UPDATE productos SET stock = stock + ?, fecha_actualizacion = datetime(\'now\') WHERE id = ?').run(cantidad, id);
    } else {
      db.prepare('UPDATE productos SET stock = ?, fecha_actualizacion = datetime(\'now\') WHERE id = ?').run(cantidad, id);
    }

    const updated = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
    return { status: 200, data: { mensaje: 'Stock actualizado', producto: updated } };
  });

  // GET /api/categorias - Listar categorías
  router.get('/api/categorias', async (req) => {
    const categorias = db.prepare('SELECT * FROM categorias ORDER BY nombre').all();
    return { status: 200, data: { categorias } };
  });

  // POST /api/categorias - Crear categoría (admin)
  router.post('/api/categorias', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { nombre, descripcion } = req.body;
    if (!nombre) {
      return { status: 400, data: { error: 'El nombre es obligatorio' } };
    }

    const result = db.prepare('INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)').run(nombre, descripcion || null);
    return { status: 201, data: { mensaje: 'Categoría creada', categoria: { id: result.lastInsertRowid, nombre, descripcion } } };
  });
}

module.exports = registerProductRoutes;
