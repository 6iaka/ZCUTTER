import { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Simulate the exact payload that Make.com receives
    const testPayload = {
      clipId: "1750698916087_ygorii5d_441",
      title: "Test Clip Title",
      clipUrl: "/clips/1750698916087_ygorii5d_441.mp4",
      thumbnail: "https://example.com/thumbnail.jpg",
      scheduledTime: new Date().toISOString(),
      caption: "Test caption",
      hashtags: ["#test", "#video"],
      status: "scheduled",
      createdAt: new Date().toISOString()
    };

    console.log('=== TEST WEBHOOK DATA ===');
    console.log('This is what Make.com receives:');
    console.log(JSON.stringify(testPayload, null, 2));
    console.log('');
    console.log('For Dropbox module, use:');
    console.log('File path: {{1.clipUrl}}');
    console.log('This resolves to: /clips/1750698916087_ygorii5d_441.mp4');
    console.log('========================');

    return res.status(200).json({
      success: true,
      message: 'Test data logged to console',
      testPayload,
      instructions: {
        dropboxPath: 'Use {{1.clipUrl}} in Dropbox module',
        expectedValue: '/clips/1750698916087_ygorii5d_441.mp4'
      }
    });

  } catch (error) {
    console.error('Error in test webhook:', error);
    return res.status(500).json({
      error: 'Test failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 