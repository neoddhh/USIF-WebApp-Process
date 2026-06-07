import { Router } from 'express';
import { TrainingSession } from '../models/index.js';

const router = Router();

// POST /api/sessions/start — Create a new training session
router.post('/start', async (req, res) => {
  try {
    const { user_id, session_number } = req.body;

    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required.' });
    }

    const session = await TrainingSession.create({
      user_id,
      session_number: session_number || 1,
      start_time: new Date(),
    });

    return res.status(201).json(session);
  } catch (error) {
    console.error('Create session error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// PUT /api/sessions/:id/end — End a training session
router.put('/:id/end', async (req, res) => {
  try {
    const session = await TrainingSession.findByPk(req.params.id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found.' });
    }

    session.end_time = new Date();

    // Calculate total duration in seconds
    if (session.start_time) {
      const durationMs = session.end_time.getTime() - new Date(session.start_time).getTime();
      session.total_duration_sec = Math.round(durationMs / 1000);
    }

    await session.save();
    return res.json(session);
  } catch (error) {
    console.error('End session error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// PUT /api/sessions/:id/update — Update session stats
router.put('/:id/update', async (req, res) => {
  try {
    const session = await TrainingSession.findByPk(req.params.id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found.' });
    }

    const allowedFields = [
      'total_shots', 'hits', 'misses', 'accuracy',
      'l1_duration_sec', 'l2_duration_sec', 'l3_duration_sec',
      'breathing_interventions', 'avg_hr', 'max_hr',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        session[field] = req.body[field];
      }
    }

    await session.save();
    return res.json(session);
  } catch (error) {
    console.error('Update session error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

export default router;
