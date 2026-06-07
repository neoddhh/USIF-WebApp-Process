import sequelize from '../config/database.js';
import User from './User.js';
import TrainingSession from './TrainingSession.js';
import BehaviorLog from './BehaviorLog.js';
import SurveyResponse from './SurveyResponse.js';
import AdminUser from './AdminUser.js';

// ── Associations ────────────────────────────────────────────────

// User <-> TrainingSession
User.hasMany(TrainingSession, { foreignKey: 'user_id', as: 'sessions' });
TrainingSession.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// User <-> BehaviorLog
User.hasMany(BehaviorLog, { foreignKey: 'user_id', as: 'behaviorLogs' });
BehaviorLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// User <-> SurveyResponse
User.hasMany(SurveyResponse, { foreignKey: 'user_id', as: 'surveyResponses' });
SurveyResponse.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// TrainingSession <-> BehaviorLog
TrainingSession.hasMany(BehaviorLog, { foreignKey: 'session_id', as: 'behaviorLogs' });
BehaviorLog.belongsTo(TrainingSession, { foreignKey: 'session_id', as: 'session' });

export {
  sequelize,
  User,
  TrainingSession,
  BehaviorLog,
  SurveyResponse,
  AdminUser,
};
