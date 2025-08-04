import { NextApiRequest, NextApiResponse } from 'next';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    // Test basic Prisma connection
    const userCount = await prisma.user.count();
    
    // Test TikTok profiles table
    const profileCount = await prisma.tikTokProfile.count();
    
    // Test creating a simple profile
    const testProfile = await prisma.tikTokProfile.create({
      data: {
        name: 'Test Profile',
        username: 'testuser',
        encryptedPassword: 'test-encrypted-password',
        isActive: true,
        userId: 'default_user'
      }
    });
    
    // Clean up test profile
    await prisma.tikTokProfile.delete({
      where: { id: testProfile.id }
    });
    
    return res.status(200).json({
      success: true,
      message: 'TikTok profiles functionality is working',
      userCount,
      profileCount,
      testResult: 'Profile creation and deletion successful'
    });
  } catch (error) {
    console.error('Test error:', error);
    return res.status(500).json({
      error: 'Test failed',
      details: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
  } finally {
    await prisma.$disconnect();
  }
} 