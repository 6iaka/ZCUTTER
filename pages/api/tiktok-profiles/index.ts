import { NextApiRequest, NextApiResponse } from 'next';
import { getProfilesManager } from '../../../lib/tiktok-profiles';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { method } = req;

  try {
    const profilesManager = getProfilesManager();

    switch (method) {
      case 'GET':
        // Get all profiles for a user
        const { userId } = req.query;
        
        if (!userId || typeof userId !== 'string') {
          return res.status(400).json({ error: 'User ID is required' });
        }

        const profiles = await profilesManager.getProfiles(userId);
        return res.status(200).json({ success: true, profiles });

      case 'POST':
        // Create a new profile
        const { name, username, password, userId: createUserId } = req.body;

        if (!name || !username || !password || !createUserId) {
          return res.status(400).json({ error: 'Name, username, password, and userId are required' });
        }

        const newProfile = await profilesManager.createProfile({
          name,
          username,
          password,
          userId: createUserId
        });

        return res.status(201).json({ success: true, profile: newProfile });

      default:
        res.setHeader('Allow', ['GET', 'POST']);
        return res.status(405).json({ error: `Method ${method} Not Allowed` });
    }
  } catch (error) {
    console.error('Error in TikTok profiles API:', error);
    return res.status(500).json({
      error: 'Failed to process request',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 