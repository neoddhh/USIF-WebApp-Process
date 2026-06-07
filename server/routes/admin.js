import { Router } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { fn, col } from 'sequelize';
import { adminAuth } from '../middleware/auth.js';
import { User, TrainingSession, SurveyResponse, AdminUser } from '../models/index.js';

const router = Router();

// POST /api/admin/login — Admin authentication
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const admin = await AdminUser.findOne({ where: { username } });

    if (!admin) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const isValid = await bcrypt.compare(password, admin.password_hash);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = jwt.sign(
      { adminId: admin.id, role: admin.role, username: admin.username },
      process.env.JWT_SECRET,
      { expiresIn: '12h' }
    );

    return res.json({ token, role: admin.role });
  } catch (error) {
    console.error('Admin login error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/admin/dashboard — Summary statistics
router.get('/dashboard', adminAuth, async (req, res) => {
  try {
    const totalUsers = await User.count();
    const activeUsers = await User.count({ where: { status: 'active' } });
    const totalSessions = await TrainingSession.count();
    const totalSurveys = await SurveyResponse.count();

    const avgAccuracyResult = await TrainingSession.findOne({
      attributes: [[fn('AVG', col('accuracy')), 'avg_accuracy']],
      raw: true,
    });

    const avgHrResult = await TrainingSession.findOne({
      attributes: [[fn('AVG', col('avg_hr')), 'avg_hr']],
      raw: true,
    });

    const experimentalCount = await User.count({ where: { group_type: 'experimental' } });
    const controlCount = await User.count({ where: { group_type: 'control' } });

    return res.json({
      totalUsers,
      activeUsers,
      totalSessions,
      totalSurveys,
      avgAccuracy: avgAccuracyResult?.avg_accuracy ? parseFloat(avgAccuracyResult.avg_accuracy).toFixed(2) : 0,
      avgHeartRate: avgHrResult?.avg_hr ? parseFloat(avgHrResult.avg_hr).toFixed(1) : null,
      experimentalCount,
      controlCount,
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/admin/export/csv — Export all data as CSV
router.get('/export/csv', adminAuth, async (req, res) => {
  try {
    const users = await User.findAll({
      include: [
        { model: TrainingSession, as: 'sessions' },
        { model: SurveyResponse, as: 'surveyResponses' },
      ],
      order: [['id', 'ASC']],
    });

    // CSV Header
    const headers = [
      'user_id', 'name', 'group_type', 'gender', 'age',
      'vr_experience', 'shooting_experience', 'status',
      'session_id', 'session_number', 'start_time', 'end_time',
      'total_duration_sec', 'l1_duration_sec', 'l2_duration_sec', 'l3_duration_sec',
      'total_shots', 'hits', 'misses', 'accuracy',
      'breathing_interventions', 'avg_hr', 'max_hr',
    ];

    let csv = headers.join(',') + '\n';

    for (const user of users) {
      const sessions = user.sessions || [];

      if (sessions.length === 0) {
        // User with no sessions — still output a row
        const row = [
          user.id, `"${user.name}"`, user.group_type, user.gender || '', user.age || '',
          user.vr_experience || '', user.shooting_experience || '', user.status,
          '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
        ];
        csv += row.join(',') + '\n';
      } else {
        for (const session of sessions) {
          const row = [
            user.id, `"${user.name}"`, user.group_type, user.gender || '', user.age || '',
            user.vr_experience || '', user.shooting_experience || '', user.status,
            session.id, session.session_number,
            session.start_time ? new Date(session.start_time).toISOString() : '',
            session.end_time ? new Date(session.end_time).toISOString() : '',
            session.total_duration_sec, session.l1_duration_sec, session.l2_duration_sec, session.l3_duration_sec,
            session.total_shots, session.hits, session.misses, session.accuracy,
            session.breathing_interventions, session.avg_hr || '', session.max_hr || '',
          ];
          csv += row.join(',') + '\n';
        }
      }
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=usif_export.csv');
    return res.send(csv);
  } catch (error) {
    console.error('CSV export error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

export default router;
