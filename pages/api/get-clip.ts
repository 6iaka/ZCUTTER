import { NextApiRequest, NextApiResponse } from 'next';
import { PrismaClient } from '@prisma/client';
import { getDropboxClient } from '../../lib/dropbox';

const prisma = new PrismaClient();

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Clip ID is required' });
  }

  try {
    // First, try to get the clip from the database
    let clip = await prisma.clip.findUnique({
      where: { id: id as string }
    });

    // If not found in database, try to get from Dropbox
    if (!clip) {
      console.log(`Clip ${id} not found in database, trying Dropbox...`);
      const dbx = await getDropboxClient();
      
      // Try to get video from /videos folder first
      try {
        const videoResponse = await dbx.filesGetTemporaryLink({
          path: `/videos/${id}.mp4`,
        });
        
        // Get metadata if available
        let metadata = null;
        try {
          const metadataResponse = await dbx.filesDownload({
            path: `/videos/${id}.json`,
          });
          metadata = JSON.parse(Buffer.from((metadataResponse.result as any).fileBinary).toString());
        } catch (error) {
          console.log('No metadata found for video, using default');
        }

        clip = {
          id: id as string,
          title: metadata?.title || `Video ${id}`,
          clipUrl: videoResponse.result.link,
          thumbnail: metadata?.thumbnail || '',
          userId: 'default_user',
          textOverlays: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          description: null
        };
      } catch (error) {
        // If not found in /videos, try /clips folder
        try {
          const clipResponse = await dbx.filesGetTemporaryLink({
            path: `/clips/${id}.mp4`,
          });
          
          // Get metadata if available
          let metadata = null;
          try {
            const metadataResponse = await dbx.filesDownload({
              path: `/clips/${id}.json`,
            });
            metadata = JSON.parse(Buffer.from((metadataResponse.result as any).fileBinary).toString());
          } catch (error) {
            console.log('No metadata found for clip, using default');
          }

          clip = {
            id: id as string,
            title: metadata?.title || metadata?.clipTitle || `Clip ${id}`,
            clipUrl: clipResponse.result.link,
            thumbnail: metadata?.thumbnail || metadata?.thumbnailUrl || '',
            userId: 'default_user',
            textOverlays: metadata?.textOverlays || [],
            createdAt: new Date(metadata?.createdAt || Date.now()),
            updatedAt: new Date(),
            description: null
          };
        } catch (clipError) {
          console.error('Clip not found in Dropbox either:', clipError);
          return res.status(404).json({ error: 'Clip not found in database or Dropbox' });
        }
      }
    } else {
      // If found in database, get temporary link from Dropbox
    const dbx = await getDropboxClient();
    const response = await dbx.filesGetTemporaryLink({
        path: clip.clipUrl,
    });
      clip.clipUrl = response.result.link;
    }

    // Return the clip data
    res.status(200).json({ 
      clip: clip
    });
  } catch (error) {
    console.error('Error getting clip:', error);
    res.status(500).json({ error: 'Failed to get clip' });
  } finally {
    await prisma.$disconnect();
  }
} 