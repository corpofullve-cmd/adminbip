const express = require('express');
const rateLimit = require('express-rate-limit');
const { getDatabase } = require('../config/db');

const apiRouter = express.Router();

const verifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    authorized: false,
    status: 'rate_limited',
    message: 'Too many verification attempts',
  },
});

apiRouter.post('/verify', verifyLimiter, (req, res) => {
  const authToken = req.get('x-auth-token');
  const expectedToken = process.env.API_AUTH_TOKEN || 'change-this-api-token';

  if (!authToken || authToken !== expectedToken) {
    return res.status(401).json({
      authorized: false,
      status: 'unauthorized',
      message: 'Invalid API token',
    });
  }

  const { license_key: licenseKey, domain } = req.body;

  if (!licenseKey || !domain) {
    return res.status(422).json({
      authorized: false,
      status: 'invalid_payload',
      message: 'license_key and domain are required',
    });
  }

  const db = getDatabase();
  const license = db
    .prepare(
      `SELECT licenses.*, clients.name AS client_name, license_plans.name AS plan_name
       FROM licenses
       INNER JOIN clients ON clients.id = licenses.client_id
       INNER JOIN license_plans ON license_plans.id = licenses.plan_id
       WHERE licenses.license_key = ?`
    )
    .get(licenseKey.trim());

  if (!license) {
    return res.status(404).json({
      authorized: false,
      status: 'not_found',
      message: 'License not found',
    });
  }

  const normalizedDomain = String(domain).trim().toLowerCase();
  const storedDomain = String(license.domain).trim().toLowerCase();
  const isExpired = Boolean(license.expires_at) && new Date(license.expires_at) < new Date();

  db.prepare('UPDATE licenses SET last_checked_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(license.id);

  if (normalizedDomain !== storedDomain) {
    return res.status(403).json({
      authorized: false,
      status: 'domain_mismatch',
      message: 'Domain does not match the registered license',
    });
  }

  if (license.status === 'suspended') {
    return res.status(403).json({
      authorized: false,
      status: 'suspended',
      message: 'License suspended',
    });
  }

  if (license.status === 'expired' || isExpired) {
    return res.status(403).json({
      authorized: false,
      status: 'expired',
      message: 'License expired',
      expires_at: license.expires_at,
    });
  }

  return res.status(200).json({
    authorized: true,
    status: 'active',
    message: 'License valid',
    expires_at: license.expires_at,
    domain: license.domain,
    plan: license.plan_name,
    client: license.client_name,
  });
});

module.exports = {
  apiRouter,
};
