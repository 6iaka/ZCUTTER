import { PrismaClient } from '@prisma/client';
import { getDropboxClient } from '../lib/dropbox';

const prisma = new PrismaClient();

export async function syncDropboxToDb() {
  try {
    console.log('Starting Dropbox to DB sync...');
    
    // Get Dropbox client with fresh token
    const dbx = await getDropboxClient();
    
    // List all files in the /clips directory
    const response = await dbx.filesListFolder({
      path: '/clips'
    });

    console.log(`Found ${response.result.entries.length} files in Dropbox /clips`);

    // For each file, create or update a clip record
    for (const entry of response.result.entries) {
      if (entry['.tag'] === 'file' && entry.name.endsWith('.mp4')) {
        // Extract the ID from the filename (e.g., "1749823846835_2tf7frvx5_1" from "1749823846835_2tf7frvx5_1.mp4")
        const match = entry.name.match(/(\d+_[a-z0-9]+_\d+)\.mp4$/);
        if (match) {
          const clipId = match[1]; // This will be like "1749823846835_2tf7frvx5_1"
          console.log(`Processing clip: ${clipId}`);
          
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
                userId: 'default_user',
                textOverlays: []
              }
            });
            console.log(`Created DB record for clip: ${clipId}`);
          } else {
            // Update existing clip record
            await prisma.clip.update({
              where: { id: clipId },
              data: {
                clipUrl: `/clips/${entry.name}`,
                updatedAt: new Date()
              }
            });
            console.log(`Updated DB record for clip: ${clipId}`);
          }
        }
      }
    }

    console.log('Sync completed successfully');
  } catch (error) {
    console.error('Error syncing Dropbox to DB:', error);
    throw error; // Re-throw to handle in the API
  } finally {
    await prisma.$disconnect();
  }
}

// Run the sync if this file is run directly
if (require.main === module) {
  syncDropboxToDb();
} 