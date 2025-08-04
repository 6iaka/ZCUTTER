import { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { webhookUrl, testData } = req.body;

    if (!webhookUrl) {
      return res.status(400).json({ error: 'Webhook URL is required' });
    }

    console.log('🧪 Testing webhook:', webhookUrl);
    console.log('📤 Sending test data:', testData);

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testData)
    });

    if (response.ok) {
      console.log('✅ Test webhook sent successfully');
      return res.status(200).json({ 
        success: true, 
        message: 'Test webhook sent successfully! Check your Make.com scenario.' 
      });
    } else {
      console.error('❌ Test webhook failed:', response.status, response.statusText);
      return res.status(400).json({ 
        error: `Webhook failed with status ${response.status}` 
      });
    }
  } catch (error) {
    console.error('❌ Error testing webhook:', error);
    return res.status(500).json({ 
      error: 'Failed to send test webhook',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 