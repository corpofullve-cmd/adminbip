function requireAuth(req, res, next) {
  if (!req.session.user) {
    req.session.flash = {
      type: 'error',
      message: 'Debes iniciar sesión para continuar.',
    };

    return res.redirect('/');
  }

  return next();
}

module.exports = {
  requireAuth,
};
