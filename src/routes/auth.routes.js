/**
 * InstrumenTodo - Rutas de Autenticación
 * Registro, Login, Perfil de usuario
 */
const db = require('../database');
const { hashPassword, verifyPassword, createToken, authenticateToken } = require('../auth');
const { sendJSON } = require('../router');

function registerAuthRoutes(router) {
  
  // POST /api/auth/registro - Registrar nuevo usuario
  router.post('/api/auth/registro', async (req) => {
    const { nombre, email, password, telefono, direccion, ciudad } = req.body;

    if (!nombre || !email || !password) {
      return { status: 400, data: { error: 'Nombre, email y contraseña son obligatorios' } };
    }

    if (password.length < 6) {
      return { status: 400, data: { error: 'La contraseña debe tener al menos 6 caracteres' } };
    }

    // Verificar si el email ya existe
    const existing = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email);
    if (existing) {
      return { status: 409, data: { error: 'El email ya está registrado' } };
    }

    const password_hash = hashPassword(password);
    const result = db.prepare(`
      INSERT INTO usuarios (nombre, email, password_hash, telefono, direccion, ciudad)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(nombre, email, password_hash, telefono || null, direccion || null, ciudad || null);

    const token = createToken({ id: result.lastInsertRowid, email, rol: 'usuario' });

    return {
      status: 201,
      data: {
        mensaje: 'Usuario registrado exitosamente',
        token,
        usuario: { id: result.lastInsertRowid, nombre, email, rol: 'usuario' }
      }
    };
  });

  // POST /api/auth/login - Iniciar sesión
  router.post('/api/auth/login', async (req) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return { status: 400, data: { error: 'Email y contraseña son obligatorios' } };
    }

    const user = db.prepare('SELECT * FROM usuarios WHERE email = ? AND activo = 1').get(email);
    if (!user) {
      return { status: 401, data: { error: 'Credenciales inválidas' } };
    }

    if (!verifyPassword(password, user.password_hash)) {
      return { status: 401, data: { error: 'Credenciales inválidas' } };
    }

    const token = createToken({ id: user.id, email: user.email, rol: user.rol });

    return {
      status: 200,
      data: {
        mensaje: 'Login exitoso',
        token,
        usuario: {
          id: user.id,
          nombre: user.nombre,
          email: user.email,
          rol: user.rol
        }
      }
    };
  });

  // GET /api/auth/perfil - Obtener perfil del usuario autenticado
  router.get('/api/auth/perfil', async (req) => {
    if (!req.user) {
      return { status: 401, data: { error: 'No autenticado' } };
    }

    const user = db.prepare('SELECT id, nombre, email, rol, telefono, direccion, ciudad, fecha_registro FROM usuarios WHERE id = ?').get(req.user.id);
    if (!user) {
      return { status: 404, data: { error: 'Usuario no encontrado' } };
    }

    return { status: 200, data: { usuario: user } };
  });

  // PUT /api/auth/perfil - Actualizar perfil del usuario
  router.put('/api/auth/perfil', async (req) => {
    if (!req.user) {
      return { status: 401, data: { error: 'No autenticado' } };
    }

    const { nombre, telefono, direccion, ciudad } = req.body;

    db.prepare(`
      UPDATE usuarios SET nombre = COALESCE(?, nombre), telefono = COALESCE(?, telefono),
      direccion = COALESCE(?, direccion), ciudad = COALESCE(?, ciudad)
      WHERE id = ?
    `).run(nombre || null, telefono || null, direccion || null, ciudad || null, req.user.id);

    const updated = db.prepare('SELECT id, nombre, email, rol, telefono, direccion, ciudad FROM usuarios WHERE id = ?').get(req.user.id);

    return { status: 200, data: { mensaje: 'Perfil actualizado', usuario: updated } };
  });

  // GET /api/admin/usuarios - Listar todos los usuarios (solo admin)
  router.get('/api/admin/usuarios', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado. Se requiere rol de administrador.' } };
    }

    const usuarios = db.prepare('SELECT id, nombre, email, rol, telefono, ciudad, fecha_registro, activo FROM usuarios').all();
    return { status: 200, data: { usuarios } };
  });

  // PUT /api/admin/usuarios/:id - Actualizar usuario (admin)
  router.put('/api/admin/usuarios/:id', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { id } = req.params;
    const { rol, activo } = req.body;

    if (rol && !['usuario', 'admin'].includes(rol)) {
      return { status: 400, data: { error: 'Rol inválido' } };
    }

    db.prepare(`
      UPDATE usuarios SET rol = COALESCE(?, rol), activo = COALESCE(?, activo) WHERE id = ?
    `).run(rol || null, activo !== undefined ? activo : null, id);

    return { status: 200, data: { mensaje: 'Usuario actualizado' } };
  });

  // DELETE /api/admin/usuarios/:id - Desactivar usuario (admin)
  router.delete('/api/admin/usuarios/:id', async (req) => {
    if (!req.user || req.user.rol !== 'admin') {
      return { status: 403, data: { error: 'Acceso denegado' } };
    }

    const { id } = req.params;
    db.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').run(id);
    return { status: 200, data: { mensaje: 'Usuario desactivado' } };
  });
}

module.exports = registerAuthRoutes;
