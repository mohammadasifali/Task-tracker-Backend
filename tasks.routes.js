const express = require('express');

const router = express.Router();

 //  GET single task by ID

router.get('/:id', (req, res) => {

  const task = tasks.find(t => t.id === parseInt(req.params.id));

  if (!task) return res.status(404).json({ message: "Task not found" });

  res.json(task);

});

