import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId } = req.query;
  if (!videoId) {
    return res.status(400).json({ error: 'Video ID is required' });
  }

  try {
    const dbx = await getDropboxClient();
    const response = await dbx.filesGetTemporaryLink({
      path: `/videos/${videoId}/video.mp4`,
    });

    res.status(200).json({ downloadUrl: response.result.link });
  } catch (error) {
    console.error('Error getting download link:', error);
    res.status(500).json({ error: 'Failed to get download link' });
  }
} 