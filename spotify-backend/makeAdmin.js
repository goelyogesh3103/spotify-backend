import mongoose from 'mongoose';
import 'dotenv/config';
import userModel from './src/models/userModel.js';

const makeAdmin = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(`${process.env.MONGODB_URI}/spotify`);
    console.log('Connected to MongoDB');

    // Get email from command line argument
    const email = process.argv[2];

    if (!email) {
      console.error('❌ Please provide an email address');
      console.log('Usage: node makeAdmin.js your-email@example.com');
      process.exit(1);
    }

    // Find user by email
    const user = await userModel.findOne({ email });

    if (!user) {
      console.error(`❌ User with email "${email}" not found`);
      process.exit(1);
    }

    // Check if already admin
    if (user.isAdmin) {
      console.log(`✅ User "${email}" is already an admin`);
      await mongoose.disconnect();
      process.exit(0);
    }

    // Make user admin
    user.isAdmin = true;
    await user.save();

    console.log(`✅ Successfully made "${email}" an admin!`);
    console.log(`   Name: ${user.name}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Admin Status: ${user.isAdmin}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

makeAdmin();


