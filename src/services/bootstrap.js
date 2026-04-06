const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getDatabase } = require('../config/db');

function createLicenseKey() {
  return `LMS-${crypto.randomBytes(4).toString('hex').toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function createVerificationToken() {
  return crypto.randomBytes(24).toString('hex');
}

function bootstrapDefaults() {
  const db = getDatabase();

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123456';
  const adminExists = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);

  if (!adminExists) {
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(
      'Administrador',
      adminEmail,
      bcrypt.hashSync(adminPassword, 10)
    );
  }

  const plans = [
    { name: 'Mensual', duration_days: 30, price: 29, description: 'Licencia mensual', is_lifetime: 0 },
    { name: 'Anual', duration_days: 365, price: 199, description: 'Licencia anual', is_lifetime: 0 },
    { name: 'Vitalicia', duration_days: null, price: 499, description: 'Licencia de por vida', is_lifetime: 1 },
  ];

  for (const plan of plans) {
    const exists = db.prepare('SELECT id FROM license_plans WHERE name = ?').get(plan.name);
    if (!exists) {
      db.prepare(
        'INSERT INTO license_plans (name, duration_days, price, description, is_lifetime, is_active) VALUES (?, ?, ?, ?, ?, 1)'
      ).run(plan.name, plan.duration_days, plan.price, plan.description, plan.is_lifetime);
    }
  }

  const clientExists = db.prepare('SELECT id FROM clients LIMIT 1').get();
  if (!clientExists) {
    const client = db
      .prepare('INSERT INTO clients (name, email, company, phone, notes) VALUES (?, ?, ?, ?, ?)')
      .run('Cliente Demo', 'cliente@example.com', 'Empresa Demo', '+1 555 0100', 'Cuenta de demostración');

    const monthlyPlan = db.prepare('SELECT id, duration_days FROM license_plans WHERE name = ?').get('Mensual');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + Number(monthlyPlan.duration_days || 30));

    const license = db.prepare(
      'INSERT INTO licenses (client_id, plan_id, domain, license_key, verification_token, issued_at, expires_at, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      client.lastInsertRowid,
      monthlyPlan.id,
      'demo.example.com',
      createLicenseKey(),
      createVerificationToken(),
      new Date().toISOString(),
      expiresAt.toISOString(),
      'active',
      'Licencia inicial de demostración'
    );

    db.prepare(
      'INSERT INTO payments (client_id, license_id, amount, currency, payment_method, reference, status, paid_at, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      client.lastInsertRowid,
      license.lastInsertRowid,
      29,
      'USD',
      'Transferencia',
      'DEMO-001',
      'paid',
      new Date().toISOString(),
      'Pago inicial de demostración'
    );
  }
}

module.exports = {
  bootstrapDefaults,
  createLicenseKey,
  createVerificationToken,
};
