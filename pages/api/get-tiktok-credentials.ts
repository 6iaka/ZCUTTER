import { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const username = process.env.TIKTOK_USERNAME;
    const password = process.env.TIKTOK_PASSWORD;

    if (!username || !password) {
      return res.status(400).json({ 
        error: 'TikTok credentials not configured',
        message: 'Please set TIKTOK_USERNAME and TIKTOK_PASSWORD in your environment variables'
      });
    }

    // Return a masked version of the credentials for display
    const maskedUsername = username.length > 2 
      ? username.substring(0, 2) + '*'.repeat(username.length - 2)
      : '***';
    
    const maskedPassword = '*'.repeat(password.length);

    return res.status(200).json({
      success: true,
      credentials: {
        username: maskedUsername,
        password: maskedPassword,
        isConfigured: true
      },
      message: 'TikTok credentials are configured'
    });

  } catch (error) {
    console.error('Error getting TikTok credentials:', error);
    return res.status(500).json({
      error: 'Failed to get TikTok credentials',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 