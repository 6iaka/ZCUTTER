import { NextApiRequest, NextApiResponse } from 'next';
import { getProfilesManager } from '../../../lib/tiktok-profiles';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { method } = req;
  const { id } = req.query;

  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  try {
    const profilesManager = getProfilesManager();

    switch (method) {
      case 'GET':
        // Get a specific profile
        const { userId } = req.query;
        
        if (!userId || typeof userId !== 'string') {
          return res.status(400).json({ error: 'User ID is required' });
        }

        const profile = await profilesManager.getProfile(id, userId);
        
        if (!profile) {
          return res.status(404).json({ error: 'Profile not found' });
        }

        return res.status(200).json({ success: true, profile });

      case 'PUT':
        // Update a profile
        const { name, username, password, isActive, userId: updateUserId } = req.body;

        if (!updateUserId) {
          return res.status(400).json({ error: 'User ID is required' });
        }

        const updateData: any = {};
        if (name !== undefined) updateData.name = name;
        if (username !== undefined) updateData.username = username;
        if (password !== undefined) updateData.password = password;
        if (isActive !== undefined) updateData.isActive = isActive;

        const updatedProfile = await profilesManager.updateProfile(id, updateUserId, updateData);
        
        if (!updatedProfile) {
          return res.status(404).json({ error: 'Profile not found' });
        }

        return res.status(200).json({ success: true, profile: updatedProfile });

      case 'DELETE':
        // Delete a profile
        const { userId: deleteUserId } = req.query;
        
        if (!deleteUserId || typeof deleteUserId !== 'string') {
          return res.status(400).json({ error: 'User ID is required' });
        }

        const deleted = await profilesManager.deleteProfile(id, deleteUserId);
        
        if (!deleted) {
          return res.status(404).json({ error: 'Profile not found' });
        }

        return res.status(200).json({ success: true, message: 'Profile deleted successfully' });

      default:
        res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
        return res.status(405).json({ error: `Method ${method} Not Allowed` });
    }
  } catch (error) {
    console.error('Error in TikTok profile API:', error);
    return res.status(500).json({
      error: 'Failed to process request',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 