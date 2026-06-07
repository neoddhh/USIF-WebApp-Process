import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

import { syncDatabase } from './config/database.js';
import usersRouter from './routes/users.js';
import sessionsRouter from './routes/sessions.js';
import behaviorRouter from './routes/behavior.js';
import surveyRouter from './routes/survey.js';
import adminRouter from './routes/admin.js';

// ── Setup ───────────────────────────────────────────────────────
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const PORT = process.env.PORT || 3000;

// ── Middleware ───────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files from client/ directory
app.use(express.static(join(__dirname, '..', 'client')));

// ── API Routes ──────────────────────────────────────────────────
app.use('/api/users', usersRouter);
app.use('/api/sessions', sessionsRouter);
app.use('/api/behavior', behaviorRouter);
app.use('/api/survey', surveyRouter);
app.use('/api/admin', adminRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Socket.IO ───────────────────────────────────────────────────
const connectedTrainees = new Map();

io.on('connection', (socket) => {
  console.log(`🔌 Socket connected: ${socket.id}`);

  // Trainee joins with their userId
  socket.on('trainee:join', (data) => {
    const { userId, name } = data;
    socket.join(`trainee:${userId}`);
    connectedTrainees.set(socket.id, { userId, name, socketId: socket.id });

    console.log(`🎯 Trainee joined: ${name} (ID: ${userId})`);

    // Notify instructors about the new trainee
    io.to('instructors').emit('trainee:connected', {
      userId,
      name,
      connectedAt: new Date().toISOString(),
    });
  });

  // Trainee sends periodic heartbeat (HR, RMSSD, level, status)
  socket.on('trainee:heartbeat', (data) => {
    const trainee = connectedTrainees.get(socket.id);
    if (trainee) {
      io.to('instructors').emit('trainee:heartbeat', {
        userId: trainee.userId,
        name: trainee.name,
        ...data,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Trainee fires a shot
  socket.on('trainee:shot', (data) => {
    const trainee = connectedTrainees.get(socket.id);
    if (trainee) {
      io.to('instructors').emit('trainee:shot', {
        userId: trainee.userId,
        name: trainee.name,
        ...data,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Instructor joins the instructors room
  socket.on('instructor:join', (data) => {
    socket.join('instructors');
    console.log(`📊 Instructor connected: ${socket.id}`);

    // Send list of currently connected trainees
    const trainees = Array.from(connectedTrainees.values());
    socket.emit('trainees:list', trainees);
  });

  // Instructor sends a command to a specific trainee
  socket.on('instructor:command', (data) => {
    const { targetUserId, command, params } = data;
    console.log(`📡 Command to trainee ${targetUserId}: ${command}`);

    io.to(`trainee:${targetUserId}`).emit('instructor:command', {
      command, // 'pause', 'resume', 'stop', 'breathe'
      params: params || {},
      timestamp: new Date().toISOString(),
    });
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    const trainee = connectedTrainees.get(socket.id);
    if (trainee) {
      console.log(`❌ Trainee disconnected: ${trainee.name} (ID: ${trainee.userId})`);
      connectedTrainees.delete(socket.id);

      // Notify instructors
      io.to('instructors').emit('trainee:disconnected', {
        userId: trainee.userId,
        name: trainee.name,
      });
    }
    console.log(`🔌 Socket disconnected: ${socket.id}`);
  });
});

// ── Start Server ────────────────────────────────────────────────
async function start() {
  try {
    await syncDatabase();

    httpServer.listen(PORT, () => {
      console.log('');
      console.log('╔══════════════════════════════════════════════╗');
      console.log('║   ★ USIF VR Military Training System ★      ║');
      console.log('║──────────────────────────────────────────────║');
      console.log(`║   Server running on http://localhost:${PORT}     ║`);
      console.log('║   Socket.IO ready for real-time comms        ║');
      console.log('╚══════════════════════════════════════════════╝');
      console.log('');
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

start();
