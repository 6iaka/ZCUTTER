import { NextApiRequest, NextApiResponse } from 'next';
import { REDIRECT_URI } from '../../lib/dropbox';
import fs from 'fs';
import path from 'path';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { code } = req.query;
  if (!code) {
    return res.status(400).json({ error: 'Authorization code is required' });
  }

  try {
    // Exchange the authorization code for an access token and refresh token
    const response = await fetch('https://api.dropbox.com/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code: code as string,
        grant_type: 'authorization_code',
        client_id: process.env.DROPBOX_APP_KEY!,
        client_secret: process.env.DROPBOX_APP_SECRET!,
        redirect_uri: REDIRECT_URI,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Error getting tokens:', data);
      return res.status(500).json({ 
        error: 'Failed to get tokens',
        details: data.error_description || 'Unknown error'
      });
    }

    // Update the .env.local file with the refresh token
    const envPath = path.join(process.cwd(), '.env.local');
    let envContent = '';
    
    try {
      envContent = fs.readFileSync(envPath, 'utf8');
    } catch (error) {
      console.log('No existing .env.local file, creating new one');
    }

    // Update or add the refresh token
    if (envContent.includes('DROPBOX_REFRESH_TOKEN=')) {
      envContent = envContent.replace(
        /DROPBOX_REFRESH_TOKEN=.*/,
        `DROPBOX_REFRESH_TOKEN=${data.refresh_token}`
      );
    } else {
      envContent += `\nDROPBOX_REFRESH_TOKEN=${data.refresh_token}`;
    }

    // Write the updated content back to .env.local
    fs.writeFileSync(envPath, envContent);

    // Return success to the client
    res.status(200).json({
      success: true,
      message: 'Dropbox tokens updated successfully'
    });
  } catch (error) {
    console.error('Error in Dropbox callback:', error);
    res.status(500).json({ 
      error: 'Failed to process Dropbox callback',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 