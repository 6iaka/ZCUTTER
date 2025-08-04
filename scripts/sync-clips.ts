import { PrismaClient } from '@prisma/client';
import { getDropboxClient } from '../lib/dropbox';

const prisma = new PrismaClient();

async function syncClips() {
  const dbx = await getDropboxClient();

  try {
    // List all files in the /clips directory
    const response = await dbx.filesListFolder({
      path: '/clips'
    });

    console.log(`Found ${response.result.entries.length} clips in Dropbox`);

    // For each file, create or update a clip record
    for (const entry of response.result.entries) {
      if (entry['.tag'] === 'file') {
        const clipId = entry.name.replace('.mp4', '');
        
        // Check if clip already exists
        const existingClip = await prisma.clip.findUnique({
          where: { id: clipId }
        });

        if (!existingClip) {
          // Create new clip record
          await prisma.clip.create({
            data: {
              id: clipId,
              title: `Clip ${clipId}`,
              clipUrl: `/clips/${entry.name}`,
              userId: 'default_user', // Replace with actual user ID if needed
              textOverlays: []
            }
          });
          console.log(`Created clip record for ${clipId}`);
        } else {
          console.log(`Clip ${clipId} already exists in database`);
        }
      }
    }

    console.log('Sync completed successfully');
  } catch (error) {
    console.error('Error syncing clips:', error);
  } finally {
    await prisma.$disconnect();
  }
}

syncClips(); 