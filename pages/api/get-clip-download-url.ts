import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { clipId } = req.query;
  if (!clipId) {
    return res.status(400).json({ error: 'Clip ID is required' });
  }

  try {
    const dbx = await getDropboxClient();
    
    // Construct the clip path
    const clipPath = `/clips/${clipId}.mp4`;
    console.log('Getting temporary link for clip:', clipPath);

    // Get a temporary link for the clip
    const response = await dbx.filesGetTemporaryLink({
      path: clipPath,
    });

    console.log('Generated temporary link for clip:', clipId);

    // Also try to get metadata if available
    let metadata = null;
    try {
      const metadataPath = `/clips/${clipId}.json`;
      const metadataResponse = await dbx.filesDownload({
        path: metadataPath,
      });
      metadata = JSON.parse(Buffer.from((metadataResponse.result as any).fileBinary).toString());
      console.log('Found metadata for clip:', clipId);
    } catch (error) {
      console.log('No metadata found for clip:', clipId);
    }

    return res.status(200).json({
      success: true,
      clipId: clipId,
      downloadUrl: response.result.link,
      metadata: metadata,
      originalPath: clipPath
    });

  } catch (error: any) {
    console.error('Error getting clip download URL:', error);
    
    // Check if it's a path not found error
    if (error.error_summary && error.error_summary.includes('path/not_found')) {
      return res.status(404).json({
        error: 'Clip not found',
        details: `Clip with ID ${clipId} not found in Dropbox`,
        clipId: clipId,
        searchedPath: `/clips/${clipId}.mp4`
      });
    }

    return res.status(500).json({
      error: 'Failed to get clip download URL',
      details: error.error_summary || error.message,
      clipId: clipId
    });
  }
} 