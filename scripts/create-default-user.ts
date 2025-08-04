import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function createDefaultUser() {
  try {
    const user = await prisma.user.create({
      data: {
        id: 'default_user',
        name: 'Default User',
        email: 'default@example.com'
      }
    });
    console.log('Created default user:', user);
  } catch (error) {
    console.error('Error creating default user:', error);
  } finally {
    await prisma.$disconnect();
  }
}

createDefaultUser(); 