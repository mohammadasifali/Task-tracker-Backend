const express=require("express")
const{open}=require('sqlite')
const sqlite3=require('sqlite3')
const path=require("path")
const app=express()
const tasksRouter = require('./src/routes/tasks.router');
app.use(express.json())
app.use(cors())


let db=null;
const dbPath=path.join(__dirname,"task_tracker.db")
const initializeDBAndServer=async()=>{
    try{
      db=await open({
        filename:dbPath,
        driver:sqlite3.Database,
    })
    app.listen(3000,()=>{
    console.log("Server is running at http://localhost:3000")
    });

    }catch(e){
     console.log(`DB Error:${e.message}`);
     process.exit(1);

    }
    
}
initializeDBAndServer()

app.get('/tasks', async(req, res)=>{
  const { status, priority, sort } = req.query;

  // Base SQL query
  let query = 'SELECT * FROM tasks';
  const conditions = [];
  const params = [];

  // Add filtering conditions
  if (status) {
    conditions.push('status = ?');
    params.push(status);
  }

  if (priority) {
    conditions.push('priority = ?');
    params.push(priority);
  }

  // Add WHERE clause dynamically
  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }

  // Add sorting by due_date
  if (sort && (sort.toLowerCase() === 'asc' || sort.toLowerCase() === 'desc')) {
    query += ` ORDER BY due_date ${sort.toUpperCase()}`;
  }

  

  db.all(query, params, (err, rows) => {
    if (err) {
      console.error('Error fetching tasks:', err);
      return res.status(500).json({ error: 'Database error' });
    }

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  });
    
})
app.post('/tasks', (req, res) => {
  const { title, description, priority, due_date, status } = req.body;

  // Check for required fields
  if (!title || !priority || !due_date) {
    return res.status(400).json({
      success: false,
      message: 'Missing required fields: title, priority, and due_date are required.'
    });
  }

  // Optional: validate specific allowed values
  const validPriorities = ['Low', 'Medium', 'High'];
  const validStatuses = ['Open', 'In Progress', 'Done'];

  if (!validPriorities.includes(priority)) {
    return res.status(400).json({
      success: false,
      message: `Invalid priority value. Must be one of: ${validPriorities.join(', ')}`
    });
  }

  if (status && !validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `Invalid status value. Must be one of: ${validStatuses.join(', ')}`
    });
  }

  // If everything is fine
  res.status(201).json({
    success: true,
    message: 'Task created successfully!',
    task: { title, description, priority, due_date, status }
  });
});

app.get('/tasks/', async(req, res)=>{
    const { status, priority, sort } = req.query;

  // Base SQL query
  let query = 'SELECT * FROM tasks';
  const conditions = [];
  const params = [];

  // Add filtering conditions
  if (status) {
    conditions.push('status = ?');
    params.push(status);
  }

  if (priority) {
    conditions.push('priority = ?');
    params.push(priority);
  }

  // Add WHERE clause dynamically
  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }

  // Add sorting by due_date
  if (sort && (sort.toLowerCase() === 'asc' || sort.toLowerCase() === 'desc')) {
    query += ` ORDER BY due_date ${sort.toUpperCase()}`;
  }

  db.all(query, params, (err, rows) => {
    if (err) {
      console.error('Error fetching tasks:', err);
      return res.status(500).json({ error: 'Database error' });
    }

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  });

}); //End of GET API

app.patch('/tasks/:id', (req, res) => {
  const { id } = req.params;
  const { status, priority } = req.body;

  // Validate that at least one field is provided
  if (!status && !priority) {
    return res.status(400).json({
      success: false,
      message: 'Please provide at least one field to update (status or priority).'
    });
  }

  // Build the dynamic update query
  const updates = [];
  const params = [];

  if (status) {
    const validStatuses = ['Open', 'In Progress', 'Done'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status value. Must be one of: ${validStatuses.join(', ')}`
      });
    }
    updates.push('status = ?');
    params.push(status);
  }

  if (priority) {
    const validPriorities = ['Low', 'Medium', 'High'];
    if (!validPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: `Invalid priority value. Must be one of: ${validPriorities.join(', ')}`
      });
    }
    updates.push('priority = ?');
    params.push(priority);
  }

  // Add the task ID at the end for the WHERE clause
  params.push(id);

  // Final SQL query
  const sql = `UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`;

  db.run(sql, params, function (err) {
    if (err) {
      console.error('Database update error:', err);
      return res.status(500).json({ success: false, message: 'Database error.' });
    }

    // Check if any row was updated
    if (this.changes === 0) {
      return res.status(404).json({
        success: false,
        message: `No task found with ID ${id}`
      });
    }

    res.json({
      success: true,
      message: 'Task updated successfully!',
      updatedFields: { status, priority }
    });
  });
});


app.get('/insights', (req, res) => {
  //Run multiple aggregate queries
  const insights = {};

  //Count of open tasks
  db.get(`SELECT COUNT(*) AS openCount FROM tasks WHERE status = 'Open'`, (err, row1) => {
    if (err) return res.status(500).json({ error: 'Database error: open tasks' });
    insights.openTasks = row1.openCount;

    //Count of tasks grouped by priority
    db.all(`SELECT priority, COUNT(*) AS count FROM tasks GROUP BY priority`, (err, rows2) => {
      if (err) return res.status(500).json({ error: 'Database error: priority count' });
      insights.tasksByPriority = rows2;

      //Count of tasks due within next 3 days
      db.get(
        `SELECT COUNT(*) AS dueSoon FROM tasks 
         WHERE DATE(due_date) BETWEEN DATE('now') AND DATE('now', '+3 day')`,
        (err, row3) => {
          if (err) return res.status(500).json({ error: 'Database error: due soon count' });
          insights.dueSoon = row3.dueSoon;

          //Generate AI-like Summary
          const summary = generateSummary(insights);

          //Return final response
          res.json({
            success: true,
            data: insights,
            summary: summary
          });
        }
      );
    });
  });
});

/**
 * Helper function: generate rule-based summary
 */
function generateSummary({ openTasks, tasksByPriority, dueSoon }) {
  if (!openTasks && !tasksByPriority?.length) return 'No task data available yet.';

  const totalTasks = tasksByPriority.reduce((sum, p) => sum + p.count, 0);
  const highPriority = tasksByPriority.find(p => p.priority === 'High')?.count || 0;
  const mediumPriority = tasksByPriority.find(p => p.priority === 'Medium')?.count || 0;
  const lowPriority = tasksByPriority.find(p => p.priority === 'Low')?.count || 0;

  const highPercent = totalTasks ? Math.round((highPriority / totalTasks) * 100) : 0;

  // Build AI-like rule-based insights
  let summary = `You currently have ${openTasks} open tasks. `;
  summary += `${dueSoon} task(s) are due within the next 3 days. `;

  if (highPercent > 60) {
    summary += `Most of your tasks (${highPercent}%) are high priority — consider tackling them first. `;
  } else if (mediumPriority > highPriority) {
    summary += `Most tasks are medium priority — workload seems balanced. `;
  } else {
    summary += `Your priorities look well distributed. `;
  }

  if (dueSoon > 5) {
    summary += `You have several tasks approaching their due dates.`;
  }

  return summary.trim();
}





