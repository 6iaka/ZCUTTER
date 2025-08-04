import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { clipId } = req.query;
  if (!clipId) {
    return res.status(400).json({ error: 'Clip ID is required' });
  }

  try {
    const dbx = await getDropboxClient();
    
    // Delete the video file from Dropbox
    await dbx.filesDeleteV2({
      path: `/clips/${clipId}.mp4`,
    });

    // Delete the metadata file from Dropbox
    try {
      await dbx.filesDeleteV2({
        path: `/clips/${clipId}.json`,
      });
    } catch (error) {
      console.log('Metadata file not found, skipping deletion');
    }

    // Delete from database
    try {
      await prisma.clip.delete({
        where: { id: clipId as string }
      });
    } catch (error) {
      console.log('Clip not found in database, skipping database deletion');
    }

    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error deleting clip:', error);
    res.status(500).json({ error: 'Failed to delete clip' });
  } finally {
    await prisma.$disconnect();
  }
} 