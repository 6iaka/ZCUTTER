import { NextApiRequest, NextApiResponse } from 'next';
import { PrismaClient } from '@prisma/client';
import { getDropboxClient } from '../../lib/dropbox';

const prisma = new PrismaClient();

interface ScheduledPost {
  clipId: string;
  title: string;
  clipUrl: string;
  thumbnail: string;
  scheduledTime: string;
  caption: string;
  hashtags: string[];
  webhookUrl: string;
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
      webhookUrl
    }: ScheduledPost = req.body;

    // Validate required fields
    if (!clipId || !webhookUrl) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Get a temporary download URL for the clip
    let downloadUrl = null;
    try {
      const dbx = await getDropboxClient();
      const tempLinkResponse = await dbx.filesGetTemporaryLink({
        path: clipUrl,
      });
      downloadUrl = tempLinkResponse.result.link;
      console.log('Generated temporary download URL for clip:', clipId);
    } catch (error) {
      console.warn('Could not generate download URL for clip:', clipId, error);
      // Continue without download URL - Make.com can use the direct path
    }

    // Send the post data to Make.com webhook
    const makePayload = {
      clipId,
      title,
      clipUrl,
      downloadUrl, // Add the temporary download URL
      thumbnail,
      scheduledTime,
      caption,
      hashtags,
      status: 'scheduled',
      createdAt: new Date().toISOString()
    };

    console.log('Sending to Make.com webhook:', {
      webhookUrl,
      payload: makePayload
    });

    const webhookResponse = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(makePayload),
    });

    if (!webhookResponse.ok) {
      console.error('Make.com webhook error:', webhookResponse.status, webhookResponse.statusText);
      throw new Error(`Failed to send to Make.com webhook: ${webhookResponse.statusText}`);
    }

    // Handle different response types from Make.com
    let webhookResult;
    const contentType = webhookResponse.headers.get('content-type');
    
    if (contentType && contentType.includes('application/json')) {
      webhookResult = await webhookResponse.json();
    } else {
      // Make.com often returns plain text like "Accepted"
      webhookResult = await webhookResponse.text();
    }

    console.log('Make.com webhook response:', webhookResult);

    // Store the scheduled post in database (optional - for tracking)
    try {
      await prisma.scheduledPost.create({
        data: {
          clipId,
          title,
          clipUrl,
          thumbnail,
          scheduledTime: new Date(scheduledTime),
          caption,
          hashtags: hashtags.join(','),
          webhookUrl,
          status: 'scheduled',
          userId: 'default_user'
        }
      });
      console.log('Scheduled post stored in database successfully');
    } catch (dbError) {
      console.warn('Failed to store scheduled post in database:', dbError);
      // Continue even if database storage fails - this is optional
    }

    return res.status(200).json({
      success: true,
      message: 'Post scheduled successfully',
      scheduledTime,
      webhookResult,
      downloadUrl: downloadUrl ? 'Generated' : 'Not available'
    });

  } catch (error) {
    console.error('Error scheduling TikTok post:', error);
    return res.status(500).json({
      error: 'Failed to schedule post',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  } finally {
    await prisma.$disconnect();
  }
} 