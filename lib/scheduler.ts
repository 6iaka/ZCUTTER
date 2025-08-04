import { PrismaClient } from '@prisma/client';
import { getTikTokBot, closeTikTokBot } from './tiktok-bot';

const prisma = new PrismaClient();

interface ScheduledPost {
  id: string;
  clipId: string;
  title: string;
  clipUrl: string;
  thumbnail: string | null;
  scheduledTime: Date;
  caption: string | null;
  hashtags: string | null;
  status: string;
  userId: string;
}

export class TikTokScheduler {
  private isRunning = false;
  private intervalId: NodeJS.Timeout | null = null;

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('Scheduler is already running');
      return;
    }

    console.log('Starting TikTok scheduler...');
    this.isRunning = true;

    // Check for posts every minute
    this.intervalId = setInterval(async () => {
      await this.processScheduledPosts();
    }, 60000); // 1 minute

    // Also process immediately on start
    await this.processScheduledPosts();
  }

  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    console.log('Stopping TikTok scheduler...');
    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    // Close the bot instance
    await closeTikTokBot();
  }

  private async processScheduledPosts(): Promise<void> {
    try {
      const now = new Date();
      const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000); // 5 minutes buffer

      // Get posts that are scheduled to be posted within the next 5 minutes
      // OR posts that are scheduled for immediate posting (within 1 minute of current time)
      const scheduledPosts = await prisma.scheduledPost.findMany({
        where: {
          status: 'scheduled',
          scheduledTime: {
            gte: new Date(now.getTime() - 1 * 60 * 1000), // Include posts from 1 minute ago (for immediate posts)
            lte: fiveMinutesFromNow
          }
        },
        orderBy: {
          scheduledTime: 'asc'
        }
      });

      if (scheduledPosts.length === 0) {
        return;
      }

      console.log(`Found ${scheduledPosts.length} posts to process`);

      // Process each post
      for (const post of scheduledPosts) {
        try {
          const isImmediate = post.scheduledTime <= now;
          console.log(`Processing ${isImmediate ? 'immediate' : 'scheduled'} post: ${post.title} (${post.scheduledTime})`);

          // Check if it's time to post
          if (post.scheduledTime <= now) {
            const success = await this.postScheduledVideo(post);
            
            // Update status in database
            await prisma.scheduledPost.update({
              where: { id: post.id },
              data: {
                status: success ? 'posted' : 'failed'
              }
            });

            if (success) {
              console.log(`Successfully posted: ${post.title}`);
            } else {
              console.error(`Failed to post: ${post.title}`);
            }
          }
        } catch (error) {
          console.error(`Error processing post ${post.id}:`, error);
          
          // Mark as failed
          await prisma.scheduledPost.update({
            where: { id: post.id },
            data: { status: 'failed' }
          });
        }
      }

    } catch (error) {
      console.error('Error in scheduler process:', error);
    }
  }

  private async postScheduledVideo(post: ScheduledPost): Promise<boolean> {
    try {
      const hashtags = post.hashtags ? post.hashtags.split(',').map(tag => tag.trim()) : [];

      const postData = {
        clipId: post.clipId,
        title: post.title,
        clipUrl: post.clipUrl,
        thumbnail: post.thumbnail || undefined,
        caption: post.caption || '',
        hashtags,
        scheduledTime: post.scheduledTime.toISOString(),
        status: 'scheduled',
        userId: post.userId
      };

      // Send webhook to Make.com instead of using bot
      const webhookUrl = process.env.MAKE_WEBHOOK_URL;
      if (!webhookUrl) {
        console.error('No Make.com webhook URL configured');
        return false;
      }

      console.log(`📤 Sending webhook to Make.com for post: ${post.title}`);
      
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(postData)
      });

      if (response.ok) {
        console.log(`✅ Webhook sent successfully for post: ${post.title}`);
        return true;
      } else {
        console.error(`❌ Failed to send webhook for post: ${post.title}`, response.status, response.statusText);
        return false;
      }
    } catch (error) {
      console.error(`Error posting scheduled video ${post.clipId}:`, error);
      return false;
    }
  }

  async schedulePost(postData: {
    clipId: string;
    title: string;
    clipUrl: string;
    thumbnail?: string;
    scheduledTime: Date;
    caption: string;
    hashtags: string[];
    userId: string;
  }): Promise<string> {
    try {
      const post = await prisma.scheduledPost.create({
        data: {
          clipId: postData.clipId,
          title: postData.title,
          clipUrl: postData.clipUrl,
          thumbnail: postData.thumbnail || '',
          scheduledTime: postData.scheduledTime,
          caption: postData.caption,
          hashtags: postData.hashtags.join(','),
          webhookUrl: 'tiktok-bot',
          status: 'scheduled',
          userId: postData.userId
        }
      });

      console.log(`Scheduled post created: ${post.id} for ${postData.scheduledTime}`);
      return post.id;
    } catch (error) {
      console.error('Error scheduling post:', error);
      throw error;
    }
  }

  async getScheduledPosts(userId: string): Promise<ScheduledPost[]> {
    return await prisma.scheduledPost.findMany({
      where: { userId },
      orderBy: { scheduledTime: 'desc' }
    });
  }

  async cancelScheduledPost(postId: string, userId: string): Promise<boolean> {
    try {
      const result = await prisma.scheduledPost.deleteMany({
        where: {
          id: postId,
          userId,
          status: 'scheduled'
        }
      });

      return result.count > 0;
    } catch (error) {
      console.error('Error canceling scheduled post:', error);
      return false;
    }
  }
}

// Singleton instance
let schedulerInstance: TikTokScheduler | null = null;

export function getScheduler(): TikTokScheduler {
  if (!schedulerInstance) {
    schedulerInstance = new TikTokScheduler();
  }
  return schedulerInstance;
}

// Start scheduler when this module is imported
if (typeof window === 'undefined') { // Only on server side
  const scheduler = getScheduler();
  scheduler.start().catch(console.error);

  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log('Shutting down scheduler...');
    await scheduler.stop();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    console.log('Shutting down scheduler...');
    await scheduler.stop();
    process.exit(0);
  });
} 