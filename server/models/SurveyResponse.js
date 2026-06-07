import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const SurveyResponse = sequelize.define('SurveyResponse', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  survey_type: {
    type: DataTypes.STRING(50),
    allowNull: false,
  },
  responses: {
    type: DataTypes.JSON,
    allowNull: false,
  },
  total_score: {
    type: DataTypes.FLOAT,
    allowNull: true,
  },
  submitted_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'survey_responses',
  timestamps: false,
});

export default SurveyResponse;
