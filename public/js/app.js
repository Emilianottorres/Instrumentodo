/**
 * InstrumenTodo - Aplicación Frontend
 * SPA con JavaScript vanilla
 */

// Estado global
const state = {
  user: null,
  token: null,
  cart: [],
  products: [],
  categories: []
};

// API Helper
const API_BASE = '/api';


async function api(endpoint, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers['Authorization'] = `Bearer ${state.token}`;

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: { ...headers, ...options.headers }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error del servidor');
    return data;
  } catch (err) {
    throw err;
  }
}

// Toast notifications
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}


// Navigation
function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');

  // Page-specific logic
  if (page === 'catalogo') loadProducts();
  if (page === 'carrito') renderCart();
  if (page === 'mis-pedidos') loadOrders();
  if (page === 'perfil') loadProfile();
  if (page === 'admin') loadAdmin();
}

// Modals
function openModal(id) {
  document.getElementById(id).classList.add('active');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('active');
}

// Auth tabs
function switchAuthTab(tab) {
  document.querySelectorAll('.tabs .tab').forEach((t, i) => {
    t.classList.toggle('active', (tab === 'login' && i === 0) || (tab === 'registro' && i === 1));
  });
  document.getElementById('form-login').classList.toggle('hidden', tab !== 'login');
  document.getElementById('form-registro').classList.toggle('hidden', tab !== 'registro');
}


// Authentication
async function doLogin() {
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');
  errorEl.classList.add('hidden');

  try {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    state.token = data.token;
    state.user = data.usuario;
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.usuario));
    updateNavbar();
    showToast(`Bienvenido, ${data.usuario.nombre}!`, 'success');
    navigateTo('catalogo');
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
  }
}

async function doRegister() {
  const errorEl = document.getElementById('register-error');
  errorEl.classList.add('hidden');
  const body = {
    nombre: document.getElementById('reg-nombre').value,
    email: document.getElementById('reg-email').value,
    password: document.getElementById('reg-password').value,
    telefono: document.getElementById('reg-telefono').value,
    ciudad: document.getElementById('reg-ciudad').value
  };

  try {
    const data = await api('/auth/registro', { method: 'POST', body: JSON.stringify(body) });
    state.token = data.token;
    state.user = data.usuario;
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.usuario));
    updateNavbar();
    showToast('Cuenta creada exitosamente!', 'success');
    navigateTo('catalogo');
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
  }
}

function logout() {
  state.token = null;
  state.user = null;
  state.cart = [];
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  updateNavbar();
  updateCartBadge();
  showToast('Sesión cerrada', 'info');
  navigateTo('catalogo');
}


function updateNavbar() {
  const isLoggedIn = !!state.user;
  const isAdmin = state.user && state.user.rol === 'admin';

  document.getElementById('nav-login').classList.toggle('hidden', isLoggedIn);
  document.getElementById('nav-user').classList.toggle('hidden', !isLoggedIn);
  document.getElementById('nav-logout').classList.toggle('hidden', !isLoggedIn);
  document.getElementById('nav-pedidos').classList.toggle('hidden', !isLoggedIn);
  document.getElementById('nav-admin').classList.toggle('hidden', !isAdmin);

  if (isLoggedIn) {
    document.getElementById('nav-username').textContent = state.user.nombre;
  }
}

// Products
async function loadProducts() {
  try {
    const search = document.getElementById('search-input').value;
    const categoria = document.getElementById('category-filter').value;
    const orden = document.getElementById('sort-filter').value;

    let query = '?limite=50';
    if (search) query += `&buscar=${encodeURIComponent(search)}`;
    if (categoria) query += `&categoria=${categoria}`;
    if (orden) query += `&orden=${orden}`;

    const data = await api(`/productos${query}`);
    state.products = data.productos;
    renderProducts(data.productos);
  } catch (err) {
    showToast('Error cargando productos', 'error');
  }
}

async function loadCategories() {
  try {
    const data = await api('/categorias');
    state.categories = data.categorias;
    const select = document.getElementById('category-filter');
    select.innerHTML = '<option value="">Todas las categorías</option>';
    data.categorias.forEach(c => {
      select.innerHTML += `<option value="${c.id}">${c.nombre}</option>`;
    });
  } catch (err) {
    console.error('Error loading categories:', err);
  }
}


function renderProducts(products) {
  const grid = document.getElementById('products-grid');
  if (products.length === 0) {
    grid.innerHTML = '<p class="text-center" style="grid-column:1/-1;color:var(--gray);padding:2rem;">No se encontraron productos</p>';
    return;
  }

  grid.innerHTML = products.map(p => {
    let stockClass = 'stock-ok';
    let stockText = `${p.stock} en stock`;
    if (p.stock === 0) { stockClass = 'stock-out'; stockText = 'Sin stock'; }
    else if (p.stock <= 5) { stockClass = 'stock-low'; stockText = `Quedan ${p.stock}`; }

    return `
      <div class="product-card">
        <div class="product-img">
          ${p.imagen_url ? `<img src="${p.imagen_url}" alt="${p.nombre}" style="width:100%;height:100%;object-fit:contain;padding:0.5rem;">` : `
          <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="32" cy="32" r="28" stroke="#1a237e" stroke-width="2" opacity="0.3"/>
            <path d="M32 12 L32 32 L48 32" stroke="#1a237e" stroke-width="2.5" stroke-linecap="round" opacity="0.5"/>
            <circle cx="32" cy="32" r="3" fill="#1a237e" opacity="0.5"/>
          </svg>`}
        </div>
        <div class="product-info">
          <span class="product-category">${p.categoria_nombre || 'General'}</span>
          <h3 class="product-name">${p.nombre}</h3>
          <p class="product-brand">${p.marca || ''} ${p.modelo || ''}</p>
        </div>
        <div class="product-footer">
          <span class="product-price">$${p.precio.toLocaleString('es-AR', {minimumFractionDigits: 2})}</span>
          <span class="stock-badge ${stockClass}">${stockText}</span>
        </div>
        <div class="card-body" style="padding-top:0;">
          <button class="btn btn-secondary btn-sm" style="width:100%" onclick="addToCart(${p.id})" ${p.stock === 0 ? 'disabled' : ''}>
            ${p.stock === 0 ? 'Sin Stock' : 'Agregar al Carrito'}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function filterProducts() {
  loadProducts();
}


// Cart
function addToCart(productId) {
  const product = state.products.find(p => p.id === productId);
  if (!product) return;

  const existing = state.cart.find(item => item.id === productId);
  if (existing) {
    if (existing.cantidad >= product.stock) {
      showToast('No hay más stock disponible', 'warning');
      return;
    }
    existing.cantidad++;
  } else {
    state.cart.push({ ...product, cantidad: 1 });
  }

  updateCartBadge();
  saveCart();
  showToast(`${product.nombre} agregado al carrito`, 'success');
}

function removeFromCart(productId) {
  state.cart = state.cart.filter(item => item.id !== productId);
  updateCartBadge();
  saveCart();
  renderCart();
}

function updateCartQty(productId, delta) {
  const item = state.cart.find(i => i.id === productId);
  if (!item) return;

  item.cantidad += delta;
  if (item.cantidad <= 0) {
    removeFromCart(productId);
    return;
  }

  const product = state.products.find(p => p.id === productId);
  if (product && item.cantidad > product.stock) {
    item.cantidad = product.stock;
    showToast('Cantidad máxima alcanzada', 'warning');
  }

  updateCartBadge();
  saveCart();
  renderCart();
}

function updateCartBadge() {
  const total = state.cart.reduce((sum, item) => sum + item.cantidad, 0);
  document.getElementById('cart-count').textContent = total;
}

function saveCart() {
  localStorage.setItem('cart', JSON.stringify(state.cart));
}

function loadCart() {
  const saved = localStorage.getItem('cart');
  if (saved) state.cart = JSON.parse(saved);
  updateCartBadge();
}


function renderCart() {
  const container = document.getElementById('cart-items');
  const totalEl = document.getElementById('cart-total');
  const actionsEl = document.getElementById('cart-actions');

  if (state.cart.length === 0) {
    container.innerHTML = '<p class="card-body text-center" style="color:var(--gray);padding:3rem;">Tu carrito está vacío. Explora nuestro catálogo.</p>';
    totalEl.style.display = 'none';
    actionsEl.style.display = 'none';
    return;
  }

  let total = 0;
  container.innerHTML = state.cart.map(item => {
    const subtotal = item.precio * item.cantidad;
    total += subtotal;
    return `
      <div class="cart-item">
        <div class="cart-item-info">
          <div class="cart-item-name">${item.nombre}</div>
          <div style="font-size:0.85rem;color:var(--gray)">${item.marca || ''} ${item.modelo || ''}</div>
          <div class="cart-item-price">$${item.precio.toLocaleString('es-AR', {minimumFractionDigits: 2})} c/u</div>
        </div>
        <div class="cart-item-qty">
          <button onclick="updateCartQty(${item.id}, -1)">-</button>
          <span>${item.cantidad}</span>
          <button onclick="updateCartQty(${item.id}, 1)">+</button>
        </div>
        <div style="min-width:100px;text-align:right;">
          <strong>$${subtotal.toLocaleString('es-AR', {minimumFractionDigits: 2})}</strong>
          <br><button class="btn btn-danger btn-sm mt-1" onclick="removeFromCart(${item.id})">Quitar</button>
        </div>
      </div>
    `;
  }).join('');

  document.getElementById('cart-total-amount').textContent = total.toLocaleString('es-AR', {minimumFractionDigits: 2});
  totalEl.style.display = 'block';
  actionsEl.style.display = 'block';
}

function showCheckout() {
  if (!state.user) {
    showToast('Debes iniciar sesión para realizar un pedido', 'warning');
    navigateTo('login');
    return;
  }
  openModal('modal-checkout');
}


// Orders
async function placeOrder() {
  const direccion = document.getElementById('checkout-direccion').value;
  const ciudad = document.getElementById('checkout-ciudad').value;
  const telefono = document.getElementById('checkout-telefono').value;
  const notas = document.getElementById('checkout-notas').value;

  if (!direccion || !ciudad) {
    showToast('Dirección y ciudad son obligatorios', 'error');
    return;
  }

  const productos = state.cart.map(item => ({
    producto_id: item.id,
    cantidad: item.cantidad
  }));

  try {
    const data = await api('/pedidos', {
      method: 'POST',
      body: JSON.stringify({ productos, direccion_envio: direccion, ciudad_envio: ciudad, telefono_contacto: telefono, notas })
    });
    showToast('Pedido realizado exitosamente!', 'success');
    state.cart = [];
    saveCart();
    updateCartBadge();
    closeModal('modal-checkout');
    navigateTo('mis-pedidos');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadOrders() {
  try {
    const data = await api('/pedidos');
    renderOrders(data.pedidos);
  } catch (err) {
    showToast('Error cargando pedidos', 'error');
  }
}

function renderOrders(orders) {
  const container = document.getElementById('orders-list');
  if (orders.length === 0) {
    container.innerHTML = '<div class="card"><p class="card-body text-center" style="color:var(--gray);padding:2rem;">No tienes pedidos aún.</p></div>';
    return;
  }

  container.innerHTML = orders.map(order => `
    <div class="card mb-2" style="cursor:pointer" onclick="viewOrderDetail(${order.id})">
      <div class="card-body d-flex flex-between flex-center">
        <div>
          <strong>Pedido #${order.id}</strong>
          <div style="font-size:0.85rem;color:var(--gray)">${new Date(order.fecha_pedido).toLocaleDateString('es-AR')}</div>
        </div>
        <div class="text-right">
          <div class="product-price">$${order.total.toLocaleString('es-AR', {minimumFractionDigits: 2})}</div>
          <span class="badge badge-${order.estado}">${order.estado}</span>
        </div>
      </div>
    </div>
  `).join('');
}


async function viewOrderDetail(orderId) {
  try {
    const data = await api(`/pedidos/${orderId}`);
    const order = data.pedido;
    const container = document.getElementById('order-detail-content');

    container.innerHTML = `
      <div class="card mb-2">
        <div class="card-header d-flex flex-between flex-center">
          <span><strong>Pedido #${order.id}</strong></span>
          <span class="badge badge-${order.estado}">${order.estado}</span>
        </div>
        <div class="card-body">
          <p><strong>Fecha:</strong> ${new Date(order.fecha_pedido).toLocaleString('es-AR')}</p>
          <p><strong>Dirección:</strong> ${order.direccion_envio}, ${order.ciudad_envio}</p>
          ${order.telefono_contacto ? `<p><strong>Teléfono:</strong> ${order.telefono_contacto}</p>` : ''}
          ${order.notas ? `<p><strong>Notas:</strong> ${order.notas}</p>` : ''}

          <h4 class="mt-2 mb-1">Productos</h4>
          <table>
            <thead><tr><th>Producto</th><th>Cant.</th><th>Precio Unit.</th><th>Subtotal</th></tr></thead>
            <tbody>
              ${order.detalles.map(d => `
                <tr>
                  <td>${d.producto_nombre} <small style="color:var(--gray)">${d.marca || ''} ${d.modelo || ''}</small></td>
                  <td>${d.cantidad}</td>
                  <td>$${d.precio_unitario.toLocaleString('es-AR', {minimumFractionDigits: 2})}</td>
                  <td><strong>$${d.subtotal.toLocaleString('es-AR', {minimumFractionDigits: 2})}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="text-right mt-2" style="font-size:1.2rem;font-weight:700;color:var(--primary);">
            Total: $${order.total.toLocaleString('es-AR', {minimumFractionDigits: 2})}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">Seguimiento del Envío</div>
        <div class="card-body">
          ${order.seguimiento && order.seguimiento.length > 0 ? `
            <div class="timeline">
              ${order.seguimiento.map(s => `
                <div class="timeline-item">
                  <div class="timeline-date">${new Date(s.fecha).toLocaleString('es-AR')}</div>
                  <div class="timeline-estado">${s.estado}</div>
                  <div class="timeline-desc">${s.descripcion}${s.ubicacion ? ` - ${s.ubicacion}` : ''}</div>
                </div>
              `).join('')}
            </div>
          ` : '<p style="color:var(--gray)">Sin información de seguimiento aún.</p>'}
        </div>
      </div>

      ${order.estado === 'pendiente' || order.estado === 'confirmado' ? `
        <button class="btn btn-danger mt-2" onclick="cancelOrder(${order.id})">Cancelar Pedido</button>
      ` : ''}
    `;

    navigateTo('pedido-detalle');
  } catch (err) {
    showToast('Error cargando detalle del pedido', 'error');
  }
}

async function cancelOrder(orderId) {
  if (!confirm('¿Estás seguro de cancelar este pedido?')) return;
  try {
    await api(`/pedidos/${orderId}`, { method: 'DELETE' });
    showToast('Pedido cancelado', 'success');
    navigateTo('mis-pedidos');
  } catch (err) {
    showToast(err.message, 'error');
  }
}


// Profile
async function loadProfile() {
  try {
    const data = await api('/auth/perfil');
    const u = data.usuario;
    document.getElementById('perfil-nombre').value = u.nombre || '';
    document.getElementById('perfil-email').value = u.email || '';
    document.getElementById('perfil-telefono').value = u.telefono || '';
    document.getElementById('perfil-direccion').value = u.direccion || '';
    document.getElementById('perfil-ciudad').value = u.ciudad || '';
  } catch (err) {
    showToast('Error cargando perfil', 'error');
  }
}

async function updateProfile() {
  try {
    const body = {
      nombre: document.getElementById('perfil-nombre').value,
      telefono: document.getElementById('perfil-telefono').value,
      direccion: document.getElementById('perfil-direccion').value,
      ciudad: document.getElementById('perfil-ciudad').value
    };
    await api('/auth/perfil', { method: 'PUT', body: JSON.stringify(body) });
    state.user.nombre = body.nombre;
    localStorage.setItem('user', JSON.stringify(state.user));
    updateNavbar();
    showToast('Perfil actualizado!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Admin Panel
function switchAdminTab(tab) {
  const tabs = ['productos', 'pedidos', 'usuarios'];
  document.querySelectorAll('#page-admin .tabs .tab').forEach((t, i) => {
    t.classList.toggle('active', tabs[i] === tab);
  });
  tabs.forEach(t => {
    document.getElementById(`admin-tab-${t}`).classList.toggle('hidden', t !== tab);
  });

  if (tab === 'productos') loadAdminProducts();
  if (tab === 'pedidos') loadAdminOrders();
  if (tab === 'usuarios') loadAdminUsers();
}


async function loadAdmin() {
  try {
    const data = await api('/admin/estadisticas');
    const s = data.estadisticas;
    document.getElementById('admin-stats').innerHTML = `
      <div class="stat-card"><div class="stat-number">${s.totalProductos}</div><div class="stat-label">Productos</div></div>
      <div class="stat-card"><div class="stat-number">${s.totalUsuarios}</div><div class="stat-label">Usuarios</div></div>
      <div class="stat-card"><div class="stat-number">${s.totalPedidos}</div><div class="stat-label">Pedidos</div></div>
      <div class="stat-card"><div class="stat-number">$${s.ventasTotales.toLocaleString('es-AR')}</div><div class="stat-label">Ventas Totales</div></div>
      <div class="stat-card"><div class="stat-number" style="color:var(--warning)">${s.productosBajoStock}</div><div class="stat-label">Bajo Stock</div></div>
      <div class="stat-card"><div class="stat-number" style="color:var(--secondary)">${s.pedidosPendientes}</div><div class="stat-label">Pendientes</div></div>
    `;
    loadAdminProducts();
  } catch (err) {
    showToast('Error cargando panel de admin', 'error');
  }
}

async function loadAdminProducts() {
  try {
    const data = await api('/productos?limite=100');
    const tbody = document.getElementById('admin-products-body');
    tbody.innerHTML = data.productos.map(p => `
      <tr>
        <td>${p.id}</td>
        <td>${p.nombre}</td>
        <td>${p.marca || '-'}</td>
        <td>$${p.precio.toLocaleString('es-AR', {minimumFractionDigits: 2})}</td>
        <td>
          <span class="stock-badge ${p.stock === 0 ? 'stock-out' : p.stock <= 5 ? 'stock-low' : 'stock-ok'}">
            ${p.stock}
          </span>
        </td>
        <td>
          <button class="btn btn-primary btn-sm" onclick="editProduct(${p.id})">Editar</button>
          <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id})">Eliminar</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Error cargando productos', 'error');
  }
}

async function loadAdminOrders() {
  try {
    const data = await api('/pedidos');
    const tbody = document.getElementById('admin-orders-body');
    tbody.innerHTML = data.pedidos.map(o => `
      <tr>
        <td>#${o.id}</td>
        <td>${o.usuario_nombre || 'N/A'} <small style="color:var(--gray)">${o.usuario_email || ''}</small></td>
        <td>$${o.total.toLocaleString('es-AR', {minimumFractionDigits: 2})}</td>
        <td><span class="badge badge-${o.estado}">${o.estado}</span></td>
        <td>${new Date(o.fecha_pedido).toLocaleDateString('es-AR')}</td>
        <td>
          <button class="btn btn-primary btn-sm" onclick="showOrderStatusModal(${o.id}, '${o.estado}')">Estado</button>
          <button class="btn btn-outline btn-sm" onclick="viewOrderDetail(${o.id})">Ver</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Error cargando pedidos', 'error');
  }
}


async function loadAdminUsers() {
  try {
    const data = await api('/admin/usuarios');
    const tbody = document.getElementById('admin-users-body');
    tbody.innerHTML = data.usuarios.map(u => `
      <tr>
        <td>${u.id}</td>
        <td>${u.nombre}</td>
        <td>${u.email}</td>
        <td><span class="badge badge-${u.rol === 'admin' ? 'enviado' : 'confirmado'}">${u.rol}</span></td>
        <td>${new Date(u.fecha_registro).toLocaleDateString('es-AR')}</td>
        <td><span class="badge badge-${u.activo ? 'entregado' : 'cancelado'}">${u.activo ? 'Activo' : 'Inactivo'}</span></td>
        <td>
          <button class="btn btn-sm ${u.rol === 'admin' ? 'btn-outline' : 'btn-primary'}" 
            onclick="toggleUserRole(${u.id}, '${u.rol === 'admin' ? 'usuario' : 'admin'}')">
            ${u.rol === 'admin' ? 'Quitar Admin' : 'Hacer Admin'}
          </button>
          <button class="btn btn-danger btn-sm" onclick="toggleUserActive(${u.id}, ${u.activo ? 0 : 1})">
            ${u.activo ? 'Desactivar' : 'Activar'}
          </button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Error cargando usuarios', 'error');
  }
}

async function toggleUserRole(userId, newRole) {
  try {
    await api(`/admin/usuarios/${userId}`, { method: 'PUT', body: JSON.stringify({ rol: newRole }) });
    showToast('Rol actualizado', 'success');
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleUserActive(userId, active) {
  try {
    if (active === 0) {
      await api(`/admin/usuarios/${userId}`, { method: 'DELETE' });
    } else {
      await api(`/admin/usuarios/${userId}`, { method: 'PUT', body: JSON.stringify({ activo: 1 }) });
    }
    showToast('Usuario actualizado', 'success');
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}


// Product CRUD (Admin)
function showProductModal(productId = null) {
  document.getElementById('prod-edit-id').value = productId || '';
  document.getElementById('product-modal-title').textContent = productId ? 'Editar Producto' : 'Nuevo Producto';
  
  // Populate category select
  const catSelect = document.getElementById('prod-categoria');
  catSelect.innerHTML = '<option value="">Seleccionar categoría</option>';
  state.categories.forEach(c => {
    catSelect.innerHTML += `<option value="${c.id}">${c.nombre}</option>`;
  });

  if (!productId) {
    document.getElementById('prod-nombre').value = '';
    document.getElementById('prod-descripcion').value = '';
    document.getElementById('prod-precio').value = '';
    document.getElementById('prod-stock').value = '0';
    document.getElementById('prod-marca').value = '';
    document.getElementById('prod-modelo').value = '';
  }

  openModal('modal-product');
}

async function editProduct(productId) {
  try {
    const data = await api(`/productos/${productId}`);
    const p = data.producto;
    showProductModal(productId);
    document.getElementById('prod-nombre').value = p.nombre;
    document.getElementById('prod-descripcion').value = p.descripcion || '';
    document.getElementById('prod-precio').value = p.precio;
    document.getElementById('prod-stock').value = p.stock;
    document.getElementById('prod-categoria').value = p.categoria_id || '';
    document.getElementById('prod-marca').value = p.marca || '';
    document.getElementById('prod-modelo').value = p.modelo || '';
  } catch (err) {
    showToast('Error cargando producto', 'error');
  }
}

async function saveProduct() {
  const id = document.getElementById('prod-edit-id').value;
  const body = {
    nombre: document.getElementById('prod-nombre').value,
    descripcion: document.getElementById('prod-descripcion').value,
    precio: parseFloat(document.getElementById('prod-precio').value),
    stock: parseInt(document.getElementById('prod-stock').value) || 0,
    categoria_id: document.getElementById('prod-categoria').value || null,
    marca: document.getElementById('prod-marca').value,
    modelo: document.getElementById('prod-modelo').value
  };

  if (!body.nombre || !body.precio) {
    showToast('Nombre y precio son obligatorios', 'error');
    return;
  }

  try {
    if (id) {
      await api(`/productos/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      showToast('Producto actualizado', 'success');
    } else {
      await api('/productos', { method: 'POST', body: JSON.stringify(body) });
      showToast('Producto creado', 'success');
    }
    closeModal('modal-product');
    loadAdminProducts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteProduct(productId) {
  if (!confirm('¿Eliminar este producto?')) return;
  try {
    await api(`/productos/${productId}`, { method: 'DELETE' });
    showToast('Producto eliminado', 'success');
    loadAdminProducts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}


// Order Status (Admin)
function showOrderStatusModal(orderId, currentStatus) {
  document.getElementById('order-status-id').value = orderId;
  document.getElementById('order-new-status').value = currentStatus;
  document.getElementById('order-status-desc').value = '';
  document.getElementById('order-status-ubicacion').value = '';
  openModal('modal-order-status');
}

async function updateOrderStatus() {
  const id = document.getElementById('order-status-id').value;
  const estado = document.getElementById('order-new-status').value;
  const descripcion = document.getElementById('order-status-desc').value;
  const ubicacion = document.getElementById('order-status-ubicacion').value;

  try {
    await api(`/pedidos/${id}/estado`, {
      method: 'PUT',
      body: JSON.stringify({ estado, descripcion, ubicacion })
    });
    showToast('Estado del pedido actualizado', 'success');
    closeModal('modal-order-status');
    loadAdminOrders();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  // Restore session
  const savedToken = localStorage.getItem('token');
  const savedUser = localStorage.getItem('user');
  if (savedToken && savedUser) {
    state.token = savedToken;
    state.user = JSON.parse(savedUser);
  }

  updateNavbar();
  loadCart();
  loadCategories();
  loadProducts();
});
