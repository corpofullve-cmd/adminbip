const express = require('express');
const bcrypt = require('bcryptjs');
const { getDatabase } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { bootstrapDefaults, createLicenseKey, createVerificationToken } = require('../services/bootstrap');
const { formatCurrency, formatDate, getLicenseVisualStatus } = require('../utils/helpers');

const webRouter = express.Router();
bootstrapDefaults();

function render(res, view, payload = {}) {
  return res.render(view, {
    helpers: {
      formatCurrency,
      formatDate,
      getLicenseVisualStatus,
    },
    ...payload,
  });
}

webRouter.get('/', (req, res) => {
  if (req.session.user) {
    return res.redirect('/dashboard');
  }

  return render(res, 'auth/login', {
    title: 'Iniciar sesión',
  });
});

webRouter.post('/login', (req, res) => {
  const { email, password } = req.body;
  const db = getDatabase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim());

  if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash)) {
    req.session.flash = {
      type: 'error',
      message: 'Credenciales inválidas.',
    };
    return res.redirect('/');
  }

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
  };

  req.session.flash = {
    type: 'success',
    message: 'Bienvenido al panel de licencias.',
  };

  return res.redirect('/dashboard');
});

webRouter.post('/logout', requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

webRouter.get('/dashboard', requireAuth, (req, res) => {
  const db = getDatabase();
  const metrics = {
    activeSites: db.prepare("SELECT COUNT(*) AS total FROM licenses WHERE status = 'active'").get().total,
    suspendedLicenses: db.prepare("SELECT COUNT(*) AS total FROM licenses WHERE status = 'suspended'").get().total,
    expiringSoon: db.prepare("SELECT COUNT(*) AS total FROM licenses WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= datetime('now', '+15 days')").get().total,
    clients: db.prepare('SELECT COUNT(*) AS total FROM clients').get().total,
    monthlyRevenue: db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'paid' AND strftime('%Y-%m', paid_at) = strftime('%Y-%m', 'now')").get().total,
  };

  const recentLicenses = db.prepare(
    `SELECT licenses.*, clients.company, clients.name AS client_name, license_plans.name AS plan_name
     FROM licenses
     INNER JOIN clients ON clients.id = licenses.client_id
     INNER JOIN license_plans ON license_plans.id = licenses.plan_id
     ORDER BY licenses.created_at DESC
     LIMIT 5`
  ).all();

  const recentPayments = db.prepare(
    `SELECT payments.*, clients.company
     FROM payments
     INNER JOIN clients ON clients.id = payments.client_id
     ORDER BY payments.paid_at DESC
     LIMIT 5`
  ).all();

  return render(res, 'dashboard/index', {
    title: 'Dashboard',
    metrics,
    recentLicenses,
    recentPayments,
  });
});

webRouter.get('/clients', requireAuth, (req, res) => {
  const clients = getDatabase().prepare('SELECT * FROM clients ORDER BY created_at DESC').all();
  return render(res, 'clients/index', { title: 'Clientes', clients });
});

webRouter.post('/clients', requireAuth, (req, res) => {
  const { name, email, company, phone, notes } = req.body;
  getDatabase().prepare(
    'INSERT INTO clients (name, email, company, phone, notes, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)'
  ).run(name, email, company, phone || null, notes || null);

  req.session.flash = { type: 'success', message: 'Cliente creado correctamente.' };
  return res.redirect('/clients');
});

webRouter.get('/plans', requireAuth, (req, res) => {
  const plans = getDatabase().prepare('SELECT * FROM license_plans ORDER BY created_at DESC').all();
  return render(res, 'plans/index', { title: 'Planes', plans });
});

webRouter.post('/plans', requireAuth, (req, res) => {
  const { name, duration_days, price, description, is_lifetime } = req.body;
  getDatabase().prepare(
    'INSERT INTO license_plans (name, duration_days, price, description, is_lifetime, is_active, updated_at) VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)'
  ).run(name, is_lifetime ? null : Number(duration_days || 0), Number(price || 0), description || null, is_lifetime ? 1 : 0);

  req.session.flash = { type: 'success', message: 'Plan creado correctamente.' };
  return res.redirect('/plans');
});

webRouter.get('/licenses', requireAuth, (req, res) => {
  const db = getDatabase();
  const licenses = db.prepare(
    `SELECT licenses.*, clients.company, clients.name AS client_name, license_plans.name AS plan_name
     FROM licenses
     INNER JOIN clients ON clients.id = licenses.client_id
     INNER JOIN license_plans ON license_plans.id = licenses.plan_id
     ORDER BY licenses.created_at DESC`
  ).all();
  const clients = db.prepare('SELECT id, company, name FROM clients ORDER BY company ASC').all();
  const plans = db.prepare('SELECT id, name, duration_days, is_lifetime FROM license_plans WHERE is_active = 1 ORDER BY name ASC').all();

  return render(res, 'licenses/index', { title: 'Licencias', licenses, clients, plans });
});

webRouter.post('/licenses', requireAuth, (req, res) => {
  const db = getDatabase();
  const { client_id, plan_id, domain, notes } = req.body;
  const plan = db.prepare('SELECT * FROM license_plans WHERE id = ?').get(Number(plan_id));

  const issuedAt = new Date();
  let expiresAt = null;

  if (plan && !plan.is_lifetime) {
    expiresAt = new Date(issuedAt);
    expiresAt.setDate(expiresAt.getDate() + Number(plan.duration_days || 30));
  }

  db.prepare(
    'INSERT INTO licenses (client_id, plan_id, domain, license_key, verification_token, issued_at, expires_at, status, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)'
  ).run(
    Number(client_id),
    Number(plan_id),
    String(domain).trim().toLowerCase(),
    createLicenseKey(),
    createVerificationToken(),
    issuedAt.toISOString(),
    expiresAt ? expiresAt.toISOString() : null,
    'active',
    notes || null
  );

  req.session.flash = { type: 'success', message: 'Licencia creada correctamente.' };
  return res.redirect('/licenses');
});

webRouter.post('/licenses/:id/toggle', requireAuth, (req, res) => {
  const db = getDatabase();
  const license = db.prepare('SELECT id, status FROM licenses WHERE id = ?').get(Number(req.params.id));

  if (license) {
    const nextStatus = license.status === 'suspended' ? 'active' : 'suspended';
    db.prepare('UPDATE licenses SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(nextStatus, license.id);
  }

  req.session.flash = { type: 'success', message: 'Estado de licencia actualizado.' };
  return res.redirect('/licenses');
});

webRouter.get('/payments', requireAuth, (req, res) => {
  const db = getDatabase();
  const payments = db.prepare(
    `SELECT payments.*, clients.company, licenses.domain
     FROM payments
     INNER JOIN clients ON clients.id = payments.client_id
     LEFT JOIN licenses ON licenses.id = payments.license_id
     ORDER BY payments.paid_at DESC`
  ).all();
  const clients = db.prepare('SELECT id, company FROM clients ORDER BY company ASC').all();
  const licenses = db.prepare('SELECT id, domain FROM licenses ORDER BY domain ASC').all();

  return render(res, 'payments/index', { title: 'Facturación', payments, clients, licenses });
});

webRouter.post('/payments', requireAuth, (req, res) => {
  const { client_id, license_id, amount, currency, payment_method, reference, status, paid_at, notes } = req.body;
  getDatabase().prepare(
    'INSERT INTO payments (client_id, license_id, amount, currency, payment_method, reference, status, paid_at, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)'
  ).run(
    Number(client_id),
    license_id ? Number(license_id) : null,
    Number(amount || 0),
    currency || 'USD',
    payment_method,
    reference || null,
    status || 'paid',
    paid_at || new Date().toISOString(),
    notes || null
  );

  req.session.flash = { type: 'success', message: 'Pago registrado correctamente.' };
  return res.redirect('/payments');
});

module.exports = {
  webRouter,
};
