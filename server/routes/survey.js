import { Router } from 'express';
import { SurveyResponse } from '../models/index.js';

const router = Router();

// POST /api/survey/submit — Save a survey response
router.post('/submit', async (req, res) => {
  try {
    const { user_id, survey_type, responses, total_score } = req.body;

    if (!user_id || !survey_type || !responses) {
      return res.status(400).json({ error: 'user_id, survey_type, and responses are required.' });
    }

    const surveyResponse = await SurveyResponse.create({
      user_id,
      survey_type,
      responses,
      total_score: total_score || null,
      submitted_at: new Date(),
    });

    return res.status(201).json(surveyResponse);
  } catch (error) {
    console.error('Survey submit error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/survey/:userId — Get all survey responses for a user
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const responses = await SurveyResponse.findAll({
      where: { user_id: userId },
      order: [['submitted_at', 'DESC']],
    });

    return res.json(responses);
  } catch (error) {
    console.error('Get survey responses error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

export default router;
