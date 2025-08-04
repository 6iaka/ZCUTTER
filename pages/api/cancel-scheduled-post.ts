import { NextApiRequest, NextApiResponse } from 'next';
import { getScheduler } from '../../lib/scheduler';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { postId, userId } = req.query;

    if (!postId || typeof postId !== 'string') {
      return res.status(400).json({ error: 'Post ID is required' });
    }

    if (!userId || typeof userId !== 'string') {
      return res.status(400).json({ error: 'User ID is required' });
    }

    console.log(`Canceling scheduled post: ${postId} for user: ${userId}`);

    // Get scheduler instance
    const scheduler = getScheduler();

    // Cancel the scheduled post
    const success = await scheduler.cancelScheduledPost(postId, userId);

    if (success) {
      return res.status(200).json({
        success: true,
        message: 'Scheduled post canceled successfully'
      });
    } else {
      return res.status(404).json({
        error: 'Scheduled post not found or already processed'
      });
    }

  } catch (error) {
    console.error('Error canceling scheduled post:', error);
    return res.status(500).json({
      error: 'Failed to cancel scheduled post',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 