'use strict';
const usersService = require('./users.service');

exports.me = async (req, res) => {
  res.json(await usersService.getById(req.user.id));
};
