import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkDb() {
  try {
    console.log('=== DATABASE CHECK ===');
    
    // Get all clips
    const clips = await prisma.clip.findMany();
    console.log('1. Total clips in DB:', clips.length);
    console.log('2. Clip IDs:', clips.map(c => c.id));
    
    // Get all users
    const users = await prisma.user.findMany();
    console.log('3. Total users in DB:', users.length);
    console.log('4. User IDs:', users.map(u => u.id));
    
  } catch (error) {
    console.error('Error checking database:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkDb(); 