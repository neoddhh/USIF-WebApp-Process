import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { sequelize, User, AdminUser } from '../models/index.js';

async function main() {
  console.log('🔧 USIF Training System — Database Seeder');
  console.log('==========================================\n');

  try {
    // Force sync — drops and recreates all tables
    console.log('⏳ Syncing database (force: true)...');
    await sequelize.sync({ force: true });
    console.log('✅ Tables created successfully.\n');

    // Create admin user
    console.log('👤 Creating admin user...');
    const passwordHash = bcrypt.hashSync('admin123', 10);
    await AdminUser.create({
      username: 'admin',
      password_hash: passwordHash,
      role: 'super_admin',
    });
    console.log('   ✅ Admin user created (username: admin, password: admin123)\n');

    // Create 60 user slots: 30 experimental + 30 control
    console.log('👥 Creating 60 user slots...');

    const users = [];

    // 30 Experimental users
    for (let i = 1; i <= 30; i++) {
      users.push({
        name: `EXP_${String(i).padStart(2, '0')}`,
        group_type: 'experimental',
        status: 'active',
      });
    }

    // 30 Control users
    for (let i = 1; i <= 30; i++) {
      users.push({
        name: `CTR_${String(i).padStart(2, '0')}`,
        group_type: 'control',
        status: 'active',
      });
    }

    await User.bulkCreate(users);
    console.log('   ✅ 30 experimental users (EXP_01 — EXP_30)');
    console.log('   ✅ 30 control users (CTR_01 — CTR_30)\n');

    console.log('==========================================');
    console.log('🎉 Database seeded successfully!');
    console.log('==========================================');

    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
}

main();
