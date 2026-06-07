import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { User, TrainingSession, SurveyResponse } from '../models/index.js';

const router = Router();

// POST /api/users/login — Find user by name and return JWT
router.post('/login', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Name is required.' });
    }

    const user = await User.findOne({
      where: { name: name.trim() },
    });

    if (!user) {
      return res.status(404).json({ error: `User "${name}" not found. Please contact your instructor.` });
    }

    // Update last login
    user.last_login = new Date();
    await user.save();

    // Generate JWT
    const token = jwt.sign(
      { userId: user.id, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({ user, token });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/users — List all users
router.get('/', async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: ['id', 'name', 'group_type', 'status', 'last_login', 'gender', 'age'],
      order: [['id', 'ASC']],
    });
    return res.json(users);
  } catch (error) {
    console.error('List users error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/users/:id — Get user with sessions and surveys
router.get('/:id', async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      include: [
        { model: TrainingSession, as: 'sessions', order: [['start_time', 'DESC']] },
        { model: SurveyResponse, as: 'surveyResponses', order: [['submitted_at', 'DESC']] },
      ],
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json(user);
  } catch (error) {
    console.error('Get user error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

export default router;
