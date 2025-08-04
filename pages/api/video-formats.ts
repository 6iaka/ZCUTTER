import { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId } = req.query;

  if (!videoId || typeof videoId !== 'string') {
    return res.status(400).json({ error: 'Missing video ID' });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'YouTube API key is not configured' });
  }

  try {
    // First get video details
    const videoResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${videoId}&key=${apiKey}`
    );

    if (!videoResponse.ok) {
      throw new Error('Failed to fetch video details');
    }

    const videoData = await videoResponse.json();
    if (!videoData.items || videoData.items.length === 0) {
      throw new Error('Video not found');
    }

    const video = videoData.items[0];
    const title = video.snippet.title;

    // Define standard format options with estimated file sizes
    const formats = [
      {
        formatId: 'best',
        quality: 'best',
        resolution: 'Best Quality',
        filesizeMB: '100+',
        description: 'Best Quality - Combined Video+Audio (100+ MB)'
      },
      {
        formatId: '720p',
        quality: '720p',
        resolution: '1280x720',
        filesizeMB: '50-100',
        description: '720p - HD Quality (50-100 MB)'
      },
      {
        formatId: '480p',
        quality: '480p',
        resolution: '854x480',
        filesizeMB: '20-50',
        description: '480p - Standard Quality (20-50 MB)'
      },
      {
        formatId: '360p',
        quality: '360p',
        resolution: '640x360',
        filesizeMB: '10-20',
        description: '360p - Lower Quality (10-20 MB)'
      }
    ];

    return res.status(200).json({
      title,
      formats
    });
  } catch (error: any) {
    console.error('Error getting video formats:', error);
    return res.status(500).json({ 
      error: error.message || 'Failed to get video formats'
    });
  }
} 