function formatCurrency(value, currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) {
    return 'Sin fecha';
  }

  return new Date(value).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function getLicenseVisualStatus(license) {
  if (!license) {
    return { label: 'Desconocido', tone: 'slate' };
  }

  if (license.status === 'suspended') {
    return { label: 'Suspendido', tone: 'red' };
  }

  if (license.status === 'expired') {
    return { label: 'Vencido', tone: 'slate' };
  }

  if (license.expires_at) {
    const now = new Date();
    const expiry = new Date(license.expires_at);
    const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { label: 'Vencido', tone: 'slate' };
    }

    if (diffDays <= 15) {
      return { label: 'Por vencer', tone: 'amber' };
    }
  }

  return { label: 'Activo', tone: 'emerald' };
}

module.exports = {
  formatCurrency,
  formatDate,
  getLicenseVisualStatus,
};
