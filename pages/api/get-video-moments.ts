import { NextApiRequest, NextApiResponse } from 'next';
import { google } from 'googleapis';

interface VideoMoment {
  timestamp: number;
  retention: number;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId } = req.query;

  if (!videoId) {
    return res.status(400).json({ error: 'Video ID is required' });
  }

  try {
    // Initialize the YouTube API
    const youtube = google.youtube('v3');

    // Get video details
    const videoResponse = await youtube.videos.list({
      part: ['snippet', 'contentDetails', 'statistics'],
      id: [videoId as string],
      key: process.env.YOUTUBE_API_KEY
    });

    if (!videoResponse.data.items || videoResponse.data.items.length === 0) {
      return res.status(404).json({ error: 'Video not found' });
    }

    const video = videoResponse.data.items[0];
    if (!video.contentDetails?.duration) {
      return res.status(400).json({ error: 'Video duration not available' });
    }

    const duration = parseDuration(video.contentDetails.duration);

    // Create evenly spaced moments throughout the video
    const moments: VideoMoment[] = [
      { timestamp: Math.floor(duration * 0.2), retention: 1.0 }, // 20% of the way through
      { timestamp: Math.floor(duration * 0.5), retention: 1.0 }, // Middle of the video
      { timestamp: Math.floor(duration * 0.8), retention: 1.0 }  // 80% of the way through
    ];

    res.status(200).json({ moments });
  } catch (error) {
    console.error('Error fetching video moments:', error);
    res.status(500).json({ 
      error: 'Failed to fetch video moments',
      message: error instanceof Error ? error.message : 'An unexpected error occurred'
    });
  }
}

// Helper function to convert ISO 8601 duration to seconds
function parseDuration(duration: string): number {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  
  const hours = (match[1] && parseInt(match[1])) || 0;
  const minutes = (match[2] && parseInt(match[2])) || 0;
  const seconds = (match[3] && parseInt(match[3])) || 0;
  return hours * 3600 + minutes * 60 + seconds;
} 