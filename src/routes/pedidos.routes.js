/**
 * InstrumenTodo - Rutas de Pedidos y Seguimiento de Envíos
 * CRUD completo de pedidos con tracking de envío
 */
const db = require('../database');

function registerOrderRoutes(router) {

  // POST /api/pedidos - Crear nuevo pedido
  router.post('/api/pedidos', async (req) => {
    if (!req.user) {
      return { status: 401, data: { error: 'Debe iniciar sesión para realizar un pedido' } };
    }

    const { productos, direccion_envio, ciudad_envio, telefono_contacto, notas } = req.body;

    if (!productos || !Array.isArray(productos) || productos.length === 0) {
      return { status: 400, data: { error: 'Debe incluir al menos un producto' } };
    }

    if (!direccion_envio || !ciudad_envio) {
      return { status: 400, data: { error: 'Dirección y ciudad de envío son obligatorios' } };
    }

    // Validar stock y calcular total
    let total = 0;
    const items = [];

    for (const item of productos) {
      const producto = db.prepare('SELECT * FROM productos WHERE id = ? AND activo = 1').get(item.producto_id);
      if (!producto) {
        return { status: 400, data: { error: `Producto ID ${item.producto_id} no encontrado` } };
      }
      if (producto.stock < item.cantidad) {
        return { status: 400, data: { error: `Stock insuficiente para "${producto.nombre}". Disponible: ${producto.stock}` } };
      }
      const subtotal = producto.precio * item.cantidad;
      total += subtotal;
      items.push({ producto, cantidad: item.cantidad, subtotal });
    }

    // Crear pedido
    const resultPedido = db.prepare(`
      INSERT INTO pedidos (usuario_id, total, direccion_envio, ciudad_envio, telefono_contacto, notas)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(req.user.id, total, direccion_envio, ciudad_envio, telefono_contacto || null, notas || null);

    const pedidoId = resultPedido.lastInsertRowid;

    // Insertar detalle y actualizar stock
    const insertDetalle = db.prepare(`
      INSERT INTO detalle_pedido (pedido_id, producto_id, cantidad, precio_unitario, subtotal)
      VALUES (?, ?, ?, ?, ?)
    `);
    const updateStock = db.prepare('UPDATE productos SET stock = stock - ? WHERE id = ?');

    for (const item of items) {
      insertDetalle.run(pedidoId, item.producto.id, item.cantidad, item.producto.precio, item.subtotal);
      updateStock.run(item.cantidad, item.producto.id);
    }

    // Crear primer registro de seguimiento
    db.prepare(`
      INSERT INTO seguimiento_envio (pedido_id, estado, descripcion, ubicacion)
      VALUES (?, ?, ?, ?)
    `).run(pedidoId, 'pendiente', 'Pedido recibido, pendiente de confirmación', 'Sistema');

    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedidoId);
    const detalles = db.prepare(`
      SELECT dp.*, p.nombre as producto_nombre FROM detalle_pedido dp
      JOIN productos p ON dp.producto_id = p.id WHERE dp.pedido_id = ?
    `).all(pedidoId);

    return {
      status: 201,
      data: {
        mensaje: 'Pedido creado exitosamente',
        pedido: { ...pedido, detalles }
      }
    };
  });

  // GET /api/pedidos - Listar pedidos del usuario (o todos si es admin)
  router.get('/api/pedidos', async (req) => {
    if (!req.user) {
      return { status: 401, data: { error: 'No autenticado' } };
    }

    let pedidos;
    if (req.user.rol === 'admin') {
      pedidos = db.prepare(`
        SELECT p.*, u.nombre as usuario_nombre, u.email as usuario_email
        FROM pedidos p JOIN usuarios u ON p.usuario_id = u.id
        ORDER BY p.fecha_pedido DESC
      `).all();
    } else {
      pedidos = db.prepare(`
        SELECT * FROM pedidos WHERE usuario_id = ? ORDER BY fecha_pedido DESC
      `).all(req.user.id);
    }

    return { status: 200, data: { pedidos } };
  });

  // GET /api/pedidos/:id - Obtener detalle de pedido
  router.get('/api/pedidos/:id', async (req) => {
    if (!req.user) {
      return { status: 401, data: { error: 'No autenticado' } };
    }

    const { id } = req.params;
    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);

    if (!pedido) {
      return { status: 404, data: { error: 'Pedido no encontrado' } };
    }

    // Solo el dueño o admin pueden ver el pedido
    if (pedido.usuario_id !== req.user.id && req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const detalles = db.prepare(`
      SELECT dp.*, p.nombre as producto_nombre, p.marca, p.modelo
      FROM detalle_pedido dp JOIN productos p ON dp.producto_id = p.id
      WHERE dp.pedido_id = ?
    `).all(id);

    const seguimiento = db.prepare(`
      SELECT * FROM seguimiento_envio WHERE pedido_id = ? ORDER BY fecha DESC
    `).all(id);

    return {
      status: 200,
      data: { pedido: { ...pedido, detalles, seguimiento } }
    };
  });

  // PUT /api/pedidos/:id/estado - Actualizar estado del pedido (admin)
  router.put('/api/pedidos/:id/estado', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { id } = req.params;
    const { estado, descripcion, ubicacion } = req.body;

    const estadosValidos = ['pendiente', 'confirmado', 'procesando', 'enviado', 'entregado', 'cancelado'];
    if (!estado || !estadosValidos.includes(estado)) {
      return { status: 400, data: { error: `Estado inválido. Opciones: ${estadosValidos.join(', ')}` } };
    }

    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
    if (!pedido) {
      return { status: 404, data: { error: 'Pedido no encontrado' } };
    }

    // Actualizar estado del pedido
    db.prepare(`
      UPDATE pedidos SET estado = ?, fecha_actualizacion = datetime('now') WHERE id = ?
    `).run(estado, id);

    // Si se cancela, devolver stock
    if (estado === 'cancelado' && pedido.estado !== 'cancelado') {
      const detalles = db.prepare('SELECT * FROM detalle_pedido WHERE pedido_id = ?').all(id);
      const restoreStock = db.prepare('UPDATE productos SET stock = stock + ? WHERE id = ?');
      for (const det of detalles) {
        restoreStock.run(det.cantidad, det.producto_id);
      }
    }

    // Agregar registro de seguimiento
    const descDefault = {
      'pendiente': 'Pedido pendiente de confirmación',
      'confirmado': 'Pedido confirmado, preparando envío',
      'procesando': 'Pedido en proceso de preparación',
      'enviado': 'Pedido enviado al destino',
      'entregado': 'Pedido entregado exitosamente',
      'cancelado': 'Pedido cancelado'
    };

    db.prepare(`
      INSERT INTO seguimiento_envio (pedido_id, estado, descripcion, ubicacion)
      VALUES (?, ?, ?, ?)
    `).run(id, estado, descripcion || descDefault[estado], ubicacion || 'Centro de distribución');

    const updatedPedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
    const seguimiento = db.prepare('SELECT * FROM seguimiento_envio WHERE pedido_id = ? ORDER BY fecha DESC').all(id);

    return {
      status: 200,
      data: { mensaje: 'Estado actualizado', pedido: { ...updatedPedido, seguimiento } }
    };
  });

  // GET /api/pedidos/:id/seguimiento - Obtener seguimiento de envío
  router.get('/api/pedidos/:id/seguimiento', async (req) => {
    if (!req.user) {
      return { status: 401, data: { error: 'No autenticado' } };
    }

    const { id } = req.params;
    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);

    if (!pedido) {
      return { status: 404, data: { error: 'Pedido no encontrado' } };
    }

    if (pedido.usuario_id !== req.user.id && req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const seguimiento = db.prepare(`
      SELECT * FROM seguimiento_envio WHERE pedido_id = ? ORDER BY fecha ASC
    `).all(id);

    return {
      status: 200,
      data: {
        pedido_id: parseInt(id),
        estado_actual: pedido.estado,
        seguimiento
      }
    };
  });

  // POST /api/pedidos/:id/seguimiento - Agregar punto de seguimiento (admin)
  router.post('/api/pedidos/:id/seguimiento', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { id } = req.params;
    const { estado, descripcion, ubicacion } = req.body;

    if (!descripcion) {
      return { status: 400, data: { error: 'La descripción es obligatoria' } };
    }

    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
    if (!pedido) {
      return { status: 404, data: { error: 'Pedido no encontrado' } };
    }

    db.prepare(`
      INSERT INTO seguimiento_envio (pedido_id, estado, descripcion, ubicacion)
      VALUES (?, ?, ?, ?)
    `).run(id, estado || pedido.estado, descripcion, ubicacion || null);

    const seguimiento = db.prepare('SELECT * FROM seguimiento_envio WHERE pedido_id = ? ORDER BY fecha DESC').all(id);

    return { status: 201, data: { mensaje: 'Seguimiento actualizado', seguimiento } };
  });

  // DELETE /api/pedidos/:id - Cancelar pedido (usuario dueño o admin)
  router.delete('/api/pedidos/:id', async (req) => {
    if (!req.user) {
      return { status: 401, data: { error: 'No autenticado' } };
    }

    const { id } = req.params;
    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);

    if (!pedido) {
      return { status: 404, data: { error: 'Pedido no encontrado' } };
    }

    if (pedido.usuario_id !== req.user.id && req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    // Solo se puede cancelar si está en pendiente o confirmado
    if (!['pendiente', 'confirmado'].includes(pedido.estado)) {
      return { status: 400, data: { error: 'No se puede cancelar un pedido que ya está en proceso de envío' } };
    }

    // Devolver stock
    const detalles = db.prepare('SELECT * FROM detalle_pedido WHERE pedido_id = ?').all(id);
    const restoreStock = db.prepare('UPDATE productos SET stock = stock + ? WHERE id = ?');
    for (const det of detalles) {
      restoreStock.run(det.cantidad, det.producto_id);
    }

    db.prepare("UPDATE pedidos SET estado = 'cancelado', fecha_actualizacion = datetime('now') WHERE id = ?").run(id);
    db.prepare(`
      INSERT INTO seguimiento_envio (pedido_id, estado, descripcion, ubicacion)
      VALUES (?, 'cancelado', 'Pedido cancelado por el usuario', 'Sistema')
    `).run(id);

    return { status: 200, data: { mensaje: 'Pedido cancelado exitosamente' } };
  });

  // GET /api/admin/estadisticas - Dashboard de stats (admin)
  router.get('/api/admin/estadisticas', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const totalProductos = db.prepare('SELECT COUNT(*) as total FROM productos WHERE activo = 1').get().total;
    const totalUsuarios = db.prepare('SELECT COUNT(*) as total FROM usuarios WHERE activo = 1').get().total;
    const totalPedidos = db.prepare('SELECT COUNT(*) as total FROM pedidos').get().total;
    const ventasTotales = db.prepare("SELECT COALESCE(SUM(total), 0) as total FROM pedidos WHERE estado != 'cancelado'").get().total;
    const productosBajoStock = db.prepare('SELECT COUNT(*) as total FROM productos WHERE stock <= 5 AND activo = 1').get().total;
    const pedidosPendientes = db.prepare("SELECT COUNT(*) as total FROM pedidos WHERE estado IN ('pendiente', 'confirmado')").get().total;

    return {
      status: 200,
      data: {
        estadisticas: {
          totalProductos,
          totalUsuarios,
          totalPedidos,
          ventasTotales: Math.round(ventasTotales * 100) / 100,
          productosBajoStock,
          pedidosPendientes
        }
      }
    };
  });
}

module.exports = registerOrderRoutes;
