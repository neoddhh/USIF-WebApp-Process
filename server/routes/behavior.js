import { Router } from 'express';
import { fn, col } from 'sequelize';
import { BehaviorLog } from '../models/index.js';

const router = Router();

// POST /api/behavior/batch — Bulk insert behavior logs
router.post('/batch', async (req, res) => {
  try {
    const events = req.body;

    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({ error: 'Request body must be a non-empty array of events.' });
    }

    const result = await BehaviorLog.bulkCreate(events, {
      validate: true,
      ignoreDuplicates: true,
    });

    return res.status(201).json({ inserted: result.length });
  } catch (error) {
    console.error('Batch insert error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/behavior/:userId — Get behavior logs for a user
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const limit = parseInt(req.query.limit) || 1000;
    const offset = parseInt(req.query.offset) || 0;

    const logs = await BehaviorLog.findAndCountAll({
      where: { user_id: userId },
      order: [['timestamp', 'DESC']],
      limit,
      offset,
    });

    return res.json({
      total: logs.count,
      data: logs.rows,
    });
  } catch (error) {
    console.error('Get behavior logs error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/behavior/:userId/heatmap — Aggregate click data for heatmap
router.get('/:userId/heatmap', async (req, res) => {
  try {
    const { userId } = req.params;

    const heatmapData = await BehaviorLog.findAll({
      where: {
        user_id: userId,
        event_type: 'click',
      },
      attributes: [
        'click_x',
        'click_y',
        'page',
        [fn('COUNT', col('id')), 'count'],
      ],
      group: ['click_x', 'click_y', 'page'],
      raw: true,
    });

    return res.json(heatmapData);
  } catch (error) {
    console.error('Heatmap data error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

export default router;
