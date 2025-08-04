import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

const prisma = new PrismaClient();

export interface TikTokProfile {
  id: string;
  name: string;
  username: string;
  encryptedPassword: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
}

export interface CreateProfileData {
  name: string;
  username: string;
  password: string;
  userId: string;
}

export interface UpdateProfileData {
  name?: string;
  username?: string;
  password?: string;
  isActive?: boolean;
}

// Encryption key - in production, use a proper key management system
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'your-secret-key-32-chars-long!!';
const ALGORITHM = 'aes-256-cbc';

function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const key = crypto.scryptSync(ENCRYPTION_KEY, 'salt', 32);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decrypt(encryptedText: string): string {
  const textParts = encryptedText.split(':');
  const iv = Buffer.from(textParts.shift()!, 'hex');
  const encryptedData = textParts.join(':');
  const key = crypto.scryptSync(ENCRYPTION_KEY, 'salt', 32);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export class TikTokProfilesManager {
  async createProfile(data: CreateProfileData): Promise<TikTokProfile> {
    const encryptedPassword = encrypt(data.password);
    
    const profile = await prisma.tikTokProfile.create({
      data: {
        name: data.name,
        username: data.username,
        encryptedPassword,
        isActive: true,
        userId: data.userId
      }
    });

    return {
      ...profile,
      encryptedPassword: '***' // Don't return the actual encrypted password
    };
  }

  async getProfiles(userId: string): Promise<TikTokProfile[]> {
    const profiles = await prisma.tikTokProfile.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });

    return profiles.map((profile: any) => ({
      ...profile,
      encryptedPassword: '***' // Don't return the actual encrypted password
    }));
  }

  async getProfile(profileId: string, userId: string): Promise<TikTokProfile | null> {
    const profile = await prisma.tikTokProfile.findFirst({
      where: { 
        id: profileId,
        userId 
      }
    });

    if (!profile) return null;

    return {
      ...profile,
      encryptedPassword: '***' // Don't return the actual encrypted password
    };
  }

  async getActiveProfile(userId: string): Promise<TikTokProfile | null> {
    const profile = await prisma.tikTokProfile.findFirst({
      where: { 
        userId,
        isActive: true 
      }
    });

    if (!profile) return null;

    return {
      ...profile,
      encryptedPassword: '***' // Don't return the actual encrypted password
    };
  }

  async getProfileCredentials(profileId: string, userId: string): Promise<{ username: string; password: string } | null> {
    const profile = await prisma.tikTokProfile.findFirst({
      where: { 
        id: profileId,
        userId 
      }
    });

    if (!profile) return null;

    try {
      const decryptedPassword = decrypt(profile.encryptedPassword);
      return {
        username: profile.username,
        password: decryptedPassword
      };
    } catch (error) {
      console.error('Error decrypting password:', error);
      return null;
    }
  }

  async updateProfile(profileId: string, userId: string, data: UpdateProfileData): Promise<TikTokProfile | null> {
    const updateData: any = { ...data };
    
    if (data.password) {
      updateData.encryptedPassword = encrypt(data.password);
      delete updateData.password;
    }

    const profile = await prisma.tikTokProfile.updateMany({
      where: { 
        id: profileId,
        userId 
      },
      data: updateData
    });

    if (profile.count === 0) return null;

    return this.getProfile(profileId, userId);
  }

  async deleteProfile(profileId: string, userId: string): Promise<boolean> {
    const result = await prisma.tikTokProfile.deleteMany({
      where: { 
        id: profileId,
        userId 
      }
    });

    return result.count > 0;
  }

  async setActiveProfile(profileId: string, userId: string): Promise<boolean> {
    // First, deactivate all profiles for this user
    await prisma.tikTokProfile.updateMany({
      where: { userId },
      data: { isActive: false }
    });

    // Then activate the selected profile
    const result = await prisma.tikTokProfile.updateMany({
      where: { 
        id: profileId,
        userId 
      },
      data: { isActive: true }
    });

    return result.count > 0;
  }

  async testProfile(profileId: string, userId: string): Promise<{ success: boolean; message: string }> {
    const credentials = await this.getProfileCredentials(profileId, userId);
    
    if (!credentials) {
      return { success: false, message: 'Profile not found' };
    }

    try {
      // For now, just validate that we can decrypt the credentials
      // We'll implement actual TikTok login testing later
      if (credentials.username && credentials.password) {
        return { success: true, message: 'Profile credentials are valid and can be decrypted' };
      } else {
        return { success: false, message: 'Invalid credentials format' };
      }
    } catch (error) {
      return { 
        success: false, 
        message: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  }
}

// Singleton instance
let profilesManagerInstance: TikTokProfilesManager | null = null;

export function getProfilesManager(): TikTokProfilesManager {
  if (!profilesManagerInstance) {
    profilesManagerInstance = new TikTokProfilesManager();
  }
  return profilesManagerInstance;
} 