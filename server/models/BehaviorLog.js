import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const BehaviorLog = sequelize.define('BehaviorLog', {
  id: {
    type: DataTypes.BIGINT,
    primaryKey: true,
    autoIncrement: true,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  session_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  timestamp: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  event_type: {
    type: DataTypes.STRING(50),
    allowNull: false,
  },
  page: {
    type: DataTypes.STRING(200),
    allowNull: true,
  },
  element_id: {
    type: DataTypes.STRING(200),
    allowNull: true,
  },
  element_text: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  click_x: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  click_y: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  viewport_w: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  viewport_h: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  extra_data: {
    type: DataTypes.JSON,
    allowNull: true,
  },
}, {
  tableName: 'behavior_logs',
  timestamps: false,
});

export default BehaviorLog;
