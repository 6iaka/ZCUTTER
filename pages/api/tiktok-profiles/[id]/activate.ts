import { NextApiRequest, NextApiResponse } from 'next';
import { getProfilesManager } from '../../../../lib/tiktok-profiles';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id } = req.query;
  const { userId } = req.body;

  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  try {
    const profilesManager = getProfilesManager();
    const success = await profilesManager.setActiveProfile(id, userId);

    if (success) {
      return res.status(200).json({
        success: true,
        message: 'Profile activated successfully'
      });
    } else {
      return res.status(404).json({
        success: false,
        error: 'Profile not found'
      });
    }

  } catch (error) {
    console.error('Error activating TikTok profile:', error);
    return res.status(500).json({
      error: 'Failed to activate profile',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 