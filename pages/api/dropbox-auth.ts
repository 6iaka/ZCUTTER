import type { NextApiRequest, NextApiResponse } from 'next';

const DROPBOX_APP_KEY = process.env.DROPBOX_APP_KEY;
const REDIRECT_URI = 'http://localhost:3000/api/dropbox-callback';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const authUrl = `https://www.dropbox.com/oauth2/authorize?` +
    `response_type=code` +
    `&client_id=${DROPBOX_APP_KEY}` +
    `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
    `&token_access_type=offline`; // This is crucial for getting a refresh token

  res.redirect(authUrl);
} 