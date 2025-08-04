import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    console.log('=== WEBHOOK DATA RECEIVED ===');
    console.log('Headers:', req.headers);
    console.log('Body:', req.body);
    console.log('Query:', req.query);
    console.log('Raw body:', JSON.stringify(req.body, null, 2));
    console.log('===========================');

    // If the webhook contains clip data, validate the Dropbox paths
    if (req.body && req.body.clipUrl) {
      console.log('=== VALIDATING DROPBOX PATHS ===');
      try {
        const dbx = await getDropboxClient();
        
        // Check if the clip file exists
        const clipPath = req.body.clipUrl;
        console.log('Checking clip path:', clipPath);
        
        try {
          const clipResponse = await dbx.filesGetMetadata({ path: clipPath });
          console.log('✅ Clip file exists:', {
            name: clipResponse.result.name,
            path: clipResponse.result.path_display,
            size: (clipResponse.result as any).size
          });
        } catch (error: any) {
          console.log('❌ Clip file not found:', clipPath);
          console.log('Error details:', error.error_summary || error.message);
        }

        // Check if metadata file exists
        const metadataPath = clipPath.replace('.mp4', '.json');
        console.log('Checking metadata path:', metadataPath);
        
        try {
          const metadataResponse = await dbx.filesGetMetadata({ path: metadataPath });
          console.log('✅ Metadata file exists:', {
            name: metadataResponse.result.name,
            path: metadataResponse.result.path_display
          });
          
          // Try to read metadata content
          const metadataDownload = await dbx.filesDownload({ path: metadataPath });
          const metadata = JSON.parse(Buffer.from((metadataDownload.result as any).fileBinary).toString());
          console.log('✅ Metadata content:', metadata);
        } catch (error: any) {
          console.log('❌ Metadata file not found:', metadataPath);
          console.log('Error details:', error.error_summary || error.message);
        }

        // List all files in clips directory to see what's available
        try {
          const clipsList = await dbx.filesListFolder({ path: '/clips' });
          console.log('📁 Files in /clips directory:', clipsList.result.entries.map(e => e.name));
        } catch (error: any) {
          console.log('❌ Could not list /clips directory:', error.error_summary || error.message);
        }

        console.log('=== END VALIDATION ===');
      } catch (dbError) {
        console.log('❌ Dropbox client error:', dbError);
      }
    }

    // Echo back the data for Make.com to see
    return res.status(200).json({
      success: true,
      message: 'Webhook data received and logged',
      receivedData: req.body,
      headers: req.headers,
      timestamp: new Date().toISOString(),
      validation: req.body && req.body.clipUrl ? 'Dropbox paths validated' : 'No clip data to validate'
    });

  } catch (error) {
    console.error('Error in debug webhook:', error);
    return res.status(500).json({
      error: 'Debug failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 