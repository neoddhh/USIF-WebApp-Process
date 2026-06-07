import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const TrainingSession = sequelize.define('TrainingSession', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  session_number: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
  },
  start_time: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  end_time: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  total_duration_sec: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  l1_duration_sec: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  l2_duration_sec: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  l3_duration_sec: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  total_shots: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  hits: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  misses: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  accuracy: {
    type: DataTypes.FLOAT,
    defaultValue: 0,
  },
  breathing_interventions: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  avg_hr: {
    type: DataTypes.FLOAT,
    allowNull: true,
  },
  max_hr: {
    type: DataTypes.FLOAT,
    allowNull: true,
  },
}, {
  tableName: 'training_sessions',
  timestamps: false,
});

export default TrainingSession;
