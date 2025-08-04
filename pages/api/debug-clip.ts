import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { clipId } = req.query;
    
    if (!clipId) {
      return res.status(400).json({ error: 'Clip ID is required' });
    }

    const dbx = await getDropboxClient();
    
    // Check if the clip file exists
    const clipPath = `/clips/${clipId}.mp4`;
    const metadataPath = `/clips/${clipId}.json`;
    
    console.log('Checking paths:', { clipPath, metadataPath });

    let clipExists = false;
    let metadataExists = false;
    let clipInfo = null;
    let metadataInfo = null;

    try {
      // Check if clip file exists
      const clipResponse = await dbx.filesGetMetadata({ path: clipPath });
      clipExists = true;
      clipInfo = {
        name: clipResponse.result.name,
        path: clipResponse.result.path_display,
        size: (clipResponse.result as any).size,
        modified: (clipResponse.result as any).server_modified
      };
    } catch (error) {
      console.log('Clip file not found:', clipPath);
    }

    try {
      // Check if metadata file exists
      const metadataResponse = await dbx.filesGetMetadata({ path: metadataPath });
      metadataExists = true;
      
      // Try to get metadata content
      const metadataDownload = await dbx.filesDownload({ path: metadataPath });
      metadataInfo = JSON.parse(Buffer.from((metadataDownload.result as any).fileBinary).toString());
    } catch (error) {
      console.log('Metadata file not found:', metadataPath);
    }

    // List all files in clips directory to see what's available
    const clipsList = await dbx.filesListFolder({ path: '/clips' });
    const availableClips = clipsList.result.entries
      .filter(entry => entry.name.endsWith('.mp4'))
      .map(entry => ({
        name: entry.name,
        path: entry.path_display,
        size: (entry as any).size
      }));

    return res.status(200).json({
      clipId,
      clipPath,
      metadataPath,
      clipExists,
      metadataExists,
      clipInfo,
      metadataInfo,
      availableClips: availableClips.slice(0, 10), // Show first 10 clips
      totalClips: availableClips.length
    });

  } catch (error) {
    console.error('Error debugging clip:', error);
    return res.status(500).json({
      error: 'Failed to debug clip',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 