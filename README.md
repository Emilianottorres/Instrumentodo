# InstrumenTodo - Tienda Virtual de Instrumentos Industriales

Sistema web completo de comercio electrónico especializado en instrumentos industriales.
Desarrollado con Node.js nativo (sin dependencias externas).

## Características

- **Catálogo de Productos** con búsqueda, filtros por categoría y ordenamiento
- **Gestión de Stock** con control de inventario y alertas de bajo stock
- **Autenticación** de usuarios y administradores (JWT + scrypt)
- **Carrito de Compras** persistente en el navegador
- **Pedidos** con cálculo automático de totales
- **Seguimiento de Envíos** con timeline detallado de estados
- **Panel de Administración** con estadísticas, CRUD completo
- **CRUD Completo** para Productos, Usuarios y Pedidos

## Tecnologías

| Componente | Tecnología |
|-----------|-----------|
| Backend | Node.js v22+ (módulos nativos) |
| Base de Datos | SQLite (node:sqlite) |
| Autenticación | JWT (HMAC-SHA256) + scrypt |
| Frontend | HTML5, CSS3, JavaScript vanilla |
| Servidor HTTP | http (nativo) |

## Estructura del Proyecto

```
instrumentodo/
├── public/              # Frontend (archivos estáticos)
│   ├── index.html       # SPA principal
│   ├── css/styles.css   # Estilos
│   ├── js/app.js        # Lógica del frontend
│   └── img/             # Imágenes SVG
├── src/                 # Backend
│   ├── server.js        # Servidor HTTP principal
│   ├── database.js      # Configuración SQLite y esquema
│   ├── auth.js          # Autenticación y JWT
│   ├── router.js        # Mini-framework de rutas
│   └── routes/
│       ├── auth.routes.js      # Rutas de auth
│       ├── productos.routes.js # CRUD productos
│       └── pedidos.routes.js   # CRUD pedidos + tracking
├── data/                # Base de datos (auto-creada)
├── package.json
└── README.md
```

## Instalación y Ejecución

```bash
# No requiere npm install (sin dependencias externas)
node src/server.js
```

El servidor iniciará en `http://localhost:3000`

## Credenciales por Defecto

| Rol | Email | Contraseña |
|-----|-------|-----------|
| Admin | admin@instrumentodo.com | admin123 |

## API REST - Endpoints

### Autenticación
| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | /api/auth/registro | Registrar nuevo usuario |
| POST | /api/auth/login | Iniciar sesión |
| GET | /api/auth/perfil | Obtener perfil (auth) |
| PUT | /api/auth/perfil | Actualizar perfil (auth) |

### Productos (CRUD)
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | /api/productos | Listar productos (filtros, paginación) |
| GET | /api/productos/:id | Obtener producto |
| POST | /api/productos | Crear producto (admin) |
| PUT | /api/productos/:id | Actualizar producto (admin) |
| DELETE | /api/productos/:id | Eliminar producto (admin) |
| PUT | /api/productos/:id/stock | Gestión de stock (admin) |

### Categorías
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | /api/categorias | Listar categorías |
| POST | /api/categorias | Crear categoría (admin) |

### Pedidos (CRUD + Seguimiento)
| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | /api/pedidos | Crear pedido (auth) |
| GET | /api/pedidos | Listar pedidos (user/admin) |
| GET | /api/pedidos/:id | Detalle de pedido |
| DELETE | /api/pedidos/:id | Cancelar pedido |
| PUT | /api/pedidos/:id/estado | Cambiar estado (admin) |
| GET | /api/pedidos/:id/seguimiento | Ver seguimiento |
| POST | /api/pedidos/:id/seguimiento | Agregar tracking (admin) |

### Administración
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | /api/admin/estadisticas | Dashboard stats |
| GET | /api/admin/usuarios | Listar usuarios |
| PUT | /api/admin/usuarios/:id | Actualizar usuario |
| DELETE | /api/admin/usuarios/:id | Desactivar usuario |

## Base de Datos - Esquema

- **usuarios** - Gestión de cuentas con roles (usuario/admin)
- **categorias** - Clasificación de productos
- **productos** - Catálogo con stock, precios, marcas
- **pedidos** - Órdenes de compra con estados
- **detalle_pedido** - Items de cada pedido
- **seguimiento_envio** - Timeline de tracking por pedido

## Estados del Pedido

```
pendiente → confirmado → procesando → enviado → entregado
     └──────────────────────────→ cancelado
```

## Esquema CRUD

El sistema implementa operaciones CRUD completas para:

1. **Productos**: Crear, Leer (listar/detalle), Actualizar, Eliminar (soft delete)
2. **Usuarios**: Crear (registro), Leer (perfil/listado), Actualizar (perfil/rol), Eliminar (desactivar)
3. **Pedidos**: Crear, Leer (listado/detalle/seguimiento), Actualizar (estado), Eliminar (cancelar)
