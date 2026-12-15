const jwt = require('jsonwebtoken');

const generateToken = (id, role, rememberMe = false) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: rememberMe ? '30d' : process.env.JWT_EXPIRE || '1d',
  });
};

module.exports = generateToken;