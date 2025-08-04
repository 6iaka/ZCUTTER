import { Dropbox } from 'dropbox';
import fs from 'fs';
import path from 'path';
import { getDropboxClient } from '../lib/dropbox';

let dbx: Dropbox | null = null;

export async function getDropboxClient() {
  if (dbx) {
    return dbx;
  }

  const accessToken = process.env.DROPBOX_ACCESS_TOKEN;
  const refreshToken = process.env.DROPBOX_REFRESH_TOKEN;
  const appKey = process.env.DROPBOX_APP_KEY;
  const appSecret = process.env.DROPBOX_APP_SECRET;

  if (!accessToken || !refreshToken || !appKey || !appSecret) {
    throw new Error('Dropbox credentials not configured');
  }

  try {
    // Try to use the current access token
    dbx = new Dropbox({ accessToken });
    
    // Test the token
    await dbx.filesListFolder({ path: '' });
    return dbx;
  } catch (error) {
    // If token is expired, refresh it
    if (error instanceof Error && error.message.includes('expired')) {
      const response = await fetch('https://api.dropbox.com/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: appKey,
          client_secret: appSecret,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to refresh Dropbox token');
      }

      const data = await response.json();
      
      // Update .env file with new access token
      const envPath = path.join(process.cwd(), '.env');
      let envContent = '';

      try {
        envContent = fs.readFileSync(envPath, 'utf8');
      } catch (error) {
        envContent = '';
      }

      const newEnvContent = updateEnvContent(envContent, {
        DROPBOX_ACCESS_TOKEN: data.access_token,
      });

      fs.writeFileSync(envPath, newEnvContent);

      // Create new client with refreshed token
      dbx = new Dropbox({ accessToken: data.access_token });
      return dbx;
    }

    throw error;
  }
}

function updateEnvContent(content: string, updates: Record<string, string>): string {
  const lines = content.split('\n');
  const newLines: string[] = [];
  const updatedKeys = new Set<string>();

  // Update existing variables
  for (const line of lines) {
    const match = line.match(/^([A-Z_]+)=/);
    if (match) {
      const key = match[1];
      if (updates[key]) {
        newLines.push(`${key}=${updates[key]}`);
        updatedKeys.add(key);
      } else {
        newLines.push(line);
      }
    } else {
      newLines.push(line);
    }
  }

  // Add new variables
  for (const [key, value] of Object.entries(updates)) {
    if (!updatedKeys.has(key)) {
      newLines.push(`${key}=${value}`);
    }
  }

  return newLines.join('\n');
}

export async function uploadToDropbox(file: File, path: string) {
  try {
    const dbx = await getDropboxClient();
    const response = await dbx.filesUpload({
      path,
      contents: file,
    });
    return response;
  } catch (error) {
    console.error('Error uploading to Dropbox:', error);
    throw error;
  }
}

export async function getDropboxFile(path: string) {
  try {
    const dbx = await getDropboxClient();
    const response = await dbx.filesDownload({
      path,
    });
    return response;
  } catch (error) {
    console.error('Error getting file from Dropbox:', error);
    throw error;
  }
} 