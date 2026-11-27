'use strict';
const notesService = require('./notes.service');

exports.list = async (req, res) => {
  res.json(await notesService.list(req.user.id, req.query));
};

exports.create = async (req, res) => {
  res.status(201).json(await notesService.create(req.user.id, req.body.content));
};

exports.get = async (req, res) => {
  res.json(await notesService.get(req.params.id, req.user, req.ip));
};

exports.update = async (req, res) => {
  res.json(await notesService.update(req.params.id, req.user, req.body.content, req.ip));
};

exports.remove = async (req, res) => {
  await notesService.remove(req.params.id, req.user, req.ip);
  res.status(204).end();
};
