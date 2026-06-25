/**
 * InstrumenTodo - Módulo de Autenticación
 * Manejo de contraseñas con crypto nativo y tokens JWT simples
 */
const crypto = require('crypto');

// Secreto para tokens (en producción usar variable de entorno)
const JWT_SECRET = 'instrumentodo-secret-key-2024-prod';
const TOKEN_EXPIRY = 24 * 60 * 60 * 1000; // 24 horas

/**
 * Hashear contraseña con scrypt
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verificar contraseña
 */
function verifyPassword(password, storedHash) {
  const [salt, hash] = storedHash.split(':');
  const hashVerify = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(hashVerify, 'hex'));
}

/**
 * Crear token JWT simple (implementación sin librerías externas)
 */
function createToken(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Date.now();
  const tokenPayload = {
    ...payload,
    iat: now,
    exp: now + TOKEN_EXPIRY
  };

  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(tokenPayload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  return `${headerB64}.${payloadB64}.${signature}`;
}

/**
 * Verificar y decodificar token
 */
function verifyToken(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, signature] = parts;
    
    // Verificar firma
    const expectedSig = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    if (signature !== expectedSig) return null;

    // Decodificar payload
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString());

    // Verificar expiración
    if (payload.exp && Date.now() > payload.exp) return null;

    return payload;
  } catch {
    return null;
  }
}

/**
 * Middleware para extraer usuario del token
 */
function authenticateToken(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return null;
  
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
  return verifyToken(token);
}

/**
 * Verificar si el usuario es admin
 */
function isAdmin(user) {
  return user && user.rol === 'admin';
}

module.exports = {
  hashPassword,
  verifyPassword,
  createToken,
  verifyToken,
  authenticateToken,
  isAdmin
};
