import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const dbx = await getDropboxClient();
    
    // List all files in the videos directory
    const response = await dbx.filesListFolder({
      path: '/videos',
      include_media_info: true,
    });

    // Get all files and their metadata
    const files = await Promise.all(
      response.result.entries.map(async (entry) => {
        const isVideo = entry.name.endsWith('.mp4');
        const metadataPath = entry.path_display!.replace('.mp4', '.json');
        let metadata = null;

        if (isVideo) {
          try {
            const metadataResponse = await dbx.filesDownload({
              path: metadataPath,
            });
            metadata = JSON.parse(
              Buffer.from((metadataResponse.result as any).fileBinary).toString()
            );
          } catch (error) {
            console.log(`No metadata found for ${entry.name}`);
          }
        }

        return {
          name: entry.name,
          path: entry.path_display,
          isVideo,
          metadata,
        };
      })
    );

    return res.status(200).json({ files });
  } catch (error) {
    console.error('Error listing files:', error);
    return res.status(500).json({ 
      error: 'Failed to list files',
      details: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
} 