import { NextApiRequest, NextApiResponse } from 'next';
import { PrismaClient } from '@prisma/client';
import { getTikTokBot, TikTokPostData } from '../../lib/tiktok-bot';

const prisma = new PrismaClient();

interface PostRequest {
  clipId: string;
  title: string;
  clipUrl: string;
  thumbnail?: string;
  caption: string;
  hashtags: string[];
  scheduledTime?: string;
  userId: string;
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
      caption,
      hashtags,
      scheduledTime,
      userId
    }: PostRequest = req.body;

    // Validate required fields
    if (!clipId || !title || !clipUrl || !caption || !userId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    console.log(`Posting clip ${clipId} to TikTok: ${title}`);

    // Get TikTok bot instance
    const bot = await getTikTokBot(userId);
    
    console.log('TikTok bot status:', bot.getLoginStatus());

    if (!bot.isReady()) {
      console.log('TikTok bot is not ready, attempting to initialize and login...');
      
      try {
        await bot.initialize();
        const loginSuccess = await bot.login();
        
        if (!loginSuccess) {
          console.error('Failed to login to TikTok');
          throw new Error('Failed to login to TikTok. Please check your credentials.');
        }
      } catch (loginError) {
        console.error('Login error:', loginError);
        throw new Error(`TikTok login failed: ${(loginError as Error).message}`);
      }
    }

    // Prepare post data
    const postData: TikTokPostData = {
      clipId,
      title,
      clipUrl,
      thumbnail,
      caption,
      hashtags: hashtags || [],
      scheduledTime
    };

    // Post the video
    const success = await bot.postVideo(postData);

    if (success) {
      // Store the post record in database
      try {
        await prisma.scheduledPost.create({
          data: {
            clipId,
            title,
            clipUrl,
            thumbnail: thumbnail || '',
            scheduledTime: scheduledTime ? new Date(scheduledTime) : new Date(),
            caption,
            hashtags: hashtags.join(','),
            webhookUrl: 'tiktok-bot', // Mark as posted via bot
            status: 'posted',
            userId: 'default_user'
          }
        });
        console.log('Post record stored in database');
      } catch (dbError) {
        console.warn('Failed to store post record in database:', dbError);
        // Continue even if database storage fails
      }

      return res.status(200).json({
        success: true,
        message: 'Video posted to TikTok successfully!',
        clipId,
        postedAt: new Date().toISOString()
      });
    } else {
      throw new Error('Failed to post video to TikTok');
    }

  } catch (error) {
    console.error('Error posting to TikTok:', error);
    return res.status(500).json({
      error: 'Failed to post to TikTok',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  } finally {
    await prisma.$disconnect();
  }
} 