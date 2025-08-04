import { NextApiRequest, NextApiResponse } from 'next';
import { getScheduler } from '../../lib/scheduler';

interface ScheduleRequest {
  clipId: string;
  title: string;
  clipUrl: string;
  thumbnail?: string;
  scheduledTime: string;
  caption: string;
  hashtags: string[];
  userId: string;
  postNow?: boolean;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      clipId,
      title,
      clipUrl,
      thumbnail,
      scheduledTime,
      caption,
      hashtags,
      userId,
      postNow = false
    }: ScheduleRequest = req.body;

    // Validate required fields
    if (!clipId || !title || !clipUrl || !caption || !userId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    let scheduledDate: Date;
    
    if (postNow) {
      // Post immediately - set to current time
      scheduledDate = new Date();
      console.log(`Posting TikTok immediately: ${title}`);
    } else {
      // Schedule for future
      if (!scheduledTime) {
        return res.status(400).json({ error: 'Scheduled time is required when not posting immediately' });
      }
      
      scheduledDate = new Date(scheduledTime);
      const now = new Date();
      
      // Allow posting up to 5 minutes in the past (for timezone issues)
      const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
      
      if (scheduledDate < fiveMinutesAgo) {
        return res.status(400).json({ 
          error: 'Scheduled time must be in the future (or within 5 minutes of current time)' 
        });
      }

      console.log(`Scheduling TikTok post: ${title} for ${scheduledTime}`);
    }

    // Get scheduler instance
    const scheduler = getScheduler();

    // Schedule the post
    const postId = await scheduler.schedulePost({
      clipId,
      title,
      clipUrl,
      thumbnail,
      scheduledTime: scheduledDate,
      caption,
      hashtags: hashtags || [],
      userId
    });

    return res.status(200).json({
      success: true,
      message: postNow ? 'Post sent for immediate processing' : 'Post scheduled successfully',
      postId,
      scheduledTime: scheduledDate.toISOString(),
      estimatedPostTime: scheduledDate.toISOString(),
      postNow
    });

  } catch (error) {
    console.error('Error scheduling TikTok post:', error);
    return res.status(500).json({
      error: 'Failed to schedule post',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 