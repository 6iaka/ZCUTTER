import { NextApiRequest, NextApiResponse } from 'next';
import { PrismaClient } from '@prisma/client';
import { getDropboxClient } from '../../lib/dropbox';
import { syncDropboxToDb } from '../../scripts/sync-dropbox-to-db';

const prisma = new PrismaClient();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const dbx = await getDropboxClient();
    const { clipId, title } = req.body;

    // First, sync Dropbox to DB to ensure we have the latest clips
    console.log('Syncing Dropbox to DB...');
    await syncDropboxToDb();

    // Look up the original clip
    const originalClip = await prisma.clip.findUnique({
      where: { id: clipId }
    });

    if (!originalClip) {
      throw new Error('Original clip not found in database');
    }

    // Create a new title that includes "Edited" and the original title
    const newTitle = `Edited ${title || originalClip.title}`;

    // Update the clip in the database
    const updatedClip = await prisma.clip.update({
      where: { id: clipId },
      data: {
        title: newTitle
      }
    });

    return res.status(200).json({ 
      success: true, 
      clipId: updatedClip.id,
      title: updatedClip.title
    });
  } catch (error) {
    console.error('Error saving video:', error);
    return res.status(500).json({ error: 'Failed to save video' });
  } finally {
    await prisma.$disconnect();
  }
} 