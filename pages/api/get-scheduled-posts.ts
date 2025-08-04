import { NextApiRequest, NextApiResponse } from 'next';
import { getScheduler } from '../../lib/scheduler';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { userId } = req.query;

    if (!userId || typeof userId !== 'string') {
      return res.status(400).json({ error: 'User ID is required' });
    }

    console.log(`Fetching scheduled posts for user: ${userId}`);

    // Get scheduler instance
    const scheduler = getScheduler();

    // Get scheduled posts
    const posts = await scheduler.getScheduledPosts(userId);

    return res.status(200).json({
      success: true,
      posts: posts.map(post => ({
        id: post.id,
        clipId: post.clipId,
        title: post.title,
        clipUrl: post.clipUrl,
        thumbnail: post.thumbnail,
        scheduledTime: post.scheduledTime.toISOString(),
        caption: post.caption,
        hashtags: post.hashtags ? post.hashtags.split(',').map(tag => tag.trim()) : [],
        status: post.status
      }))
    });

  } catch (error) {
    console.error('Error fetching scheduled posts:', error);
    return res.status(500).json({
      error: 'Failed to fetch scheduled posts',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 