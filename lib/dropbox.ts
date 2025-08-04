import { Dropbox } from 'dropbox';

// These should be in your .env file
const DROPBOX_APP_KEY = process.env.DROPBOX_APP_KEY;
const DROPBOX_APP_SECRET = process.env.DROPBOX_APP_SECRET;
const DROPBOX_REFRESH_TOKEN = process.env.DROPBOX_REFRESH_TOKEN;

let dropboxInstance: Dropbox | null = null;
let tokenExpiry: number = 0;

export async function getDropboxClient(): Promise<Dropbox> {
  // If we have a valid instance and token hasn't expired, return it
  if (dropboxInstance && Date.now() < tokenExpiry) {
    return dropboxInstance;
  }

  if (!DROPBOX_APP_KEY || !DROPBOX_APP_SECRET || !DROPBOX_REFRESH_TOKEN) {
    console.error('Missing Dropbox configuration:', {
      hasAppKey: !!DROPBOX_APP_KEY,
      hasAppSecret: !!DROPBOX_APP_SECRET,
      hasRefreshToken: !!DROPBOX_REFRESH_TOKEN
    });
    throw new Error('Dropbox configuration is incomplete. Please check your environment variables.');
  }

  try {
    console.log('Refreshing Dropbox token...');
    // Get a new access token using the refresh token
    const response = await fetch('https://api.dropbox.com/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: DROPBOX_REFRESH_TOKEN,
        client_id: DROPBOX_APP_KEY,
        client_secret: DROPBOX_APP_SECRET,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Failed to refresh token:', data);
      throw new Error(`Failed to refresh token: ${data.error_description || 'Unknown error'}`);
    }

    console.log('Successfully refreshed Dropbox token');
    // Create new Dropbox instance with the fresh token
    dropboxInstance = new Dropbox({ accessToken: data.access_token });
    
    // Set token expiry (subtract 5 minutes to be safe)
    tokenExpiry = Date.now() + (data.expires_in * 1000) - (5 * 60 * 1000);

    return dropboxInstance;
  } catch (error) {
    console.error('Error refreshing Dropbox token:', error);
    throw new Error('Failed to initialize Dropbox client. Please check your configuration and try again.');
  }
}

export const REDIRECT_URI = 'http://localhost:3000/api/dropbox-callback';

export const getAuthUrl = () => {
  if (!DROPBOX_APP_KEY) {
    throw new Error('Dropbox app key is not configured');
  }
  return `https://www.dropbox.com/oauth2/authorize?client_id=${DROPBOX_APP_KEY}&response_type=code&redirect_uri=${encodeURIComponent(REDIRECT_URI)}`;
}; 