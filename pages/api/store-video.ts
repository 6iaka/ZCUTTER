import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { Readable } from 'stream';
import stream from 'stream';

const execAsync = promisify(exec);
const pipeline = promisify(stream.pipeline);

// Configure API route timeout (5 minutes)
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '100mb',
    },
    responseLimit: false,
    timeout: 300000, // 5 minutes
  },
};

// Helper function to get video formats
async function getVideoFormats(videoUrl: string) {
  const { stdout } = await execAsync(`yt-dlp --dump-json "${videoUrl}"`);
  const videoInfo = JSON.parse(stdout);
  
  // Filter and format the available formats
  const formats = videoInfo.formats
    .filter((format: any) => format.ext === 'mp4' && format.filesize)
    .map((format: any) => ({
      formatId: format.format_id,
      quality: format.quality,
      resolution: format.resolution,
      filesize: format.filesize,
      fps: format.fps,
      vcodec: format.vcodec,
      acodec: format.acodec,
      description: `${format.resolution}${format.fps ? ` ${format.fps}fps` : ''} - ${(format.filesize / (1024 * 1024)).toFixed(2)}MB`
    }))
    .sort((a: any, b: any) => {
      // Sort by resolution (height) and then by filesize
      const aHeight = parseInt(a.resolution.split('x')[1]);
      const bHeight = parseInt(b.resolution.split('x')[1]);
      return bHeight - aHeight;
    });

  return {
    title: videoInfo.title,
    formats
  };
}

// New endpoint to get video formats
export async function getFormats(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId } = req.query;

  if (!videoId || typeof videoId !== 'string') {
    return res.status(400).json({ error: 'Missing video ID' });
  }

  try {
    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const videoInfo = await getVideoFormats(videoUrl);
    return res.status(200).json(videoInfo);
  } catch (error: any) {
    console.error('Error getting video formats:', error);
    return res.status(500).json({ 
      error: error.message || 'Failed to get video formats'
    });
  }
}

// Helper function to convert ISO 8601 duration to seconds
function parseDuration(duration: string): number {
  if (!duration) return 0;
  
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  
  const [, hours, minutes, seconds] = match;
  return (
    (hours ? parseInt(hours) * 3600 : 0) +
    (minutes ? parseInt(minutes) * 60 : 0) +
    (seconds ? parseInt(seconds) : 0)
  );
}

// Main handler for storing videos
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId, title, channel, formatId } = req.body;

  if (!videoId || !title || !channel || !formatId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const youtubeApiKey = process.env.YOUTUBE_API_KEY;

  if (!youtubeApiKey) {
    return res.status(401).json({ error: 'API keys are required' });
  }

  try {
    const dbx = await getDropboxClient();
    // Get video info from YouTube API
    const videoResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${videoId}&key=${youtubeApiKey}`
    );

    if (!videoResponse.ok) {
      throw new Error('Failed to fetch video details from YouTube');
    }

    const videoData = await videoResponse.json();
    if (!videoData.items || videoData.items.length === 0) {
      throw new Error('Video not found on YouTube');
    }

    const videoInfo = videoData.items[0];
    
    // Create a safe filename with timestamp
    const safeTitle = title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const timestamp = new Date().getTime();
    let videoFilename = `${safeTitle}_${timestamp}.mp4`;
    let metadataFilename = `${safeTitle}_${timestamp}.json`;
    let thumbnailFilename = `${safeTitle}_${timestamp}.jpg`;

    // Create metadata
    const metadata = {
      videoId: videoId,
      id: videoId,
      title: videoInfo.snippet.title,
      channel: videoInfo.snippet.channelTitle,
      formatId: formatId,
      createdAt: new Date().toISOString(),
      downloadedAt: new Date().toISOString(),
      status: 'processing',
      thumbnail: videoInfo.snippet.thumbnails.high.url,
      duration: parseDuration(videoInfo.contentDetails.duration),
      viewCount: videoInfo.statistics.viewCount,
      publishedAt: videoInfo.snippet.publishedAt
    };
    console.log('Created metadata:', metadata);

    // Set up temporary file paths
    const tempDir = os.tmpdir();
    const tempVideoPath = path.join(tempDir, videoFilename);
    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
    
    // Download video using yt-dlp
    console.log('Starting video download...');
    const downloadCommand = `yt-dlp --cookies-from-browser chrome -f "best[ext=mp4]/best" --no-playlist -o "${tempVideoPath}" "${videoUrl}"`;
    console.log('Download command:', downloadCommand);
    
    try {
      const { stdout, stderr } = await execAsync(downloadCommand);
      console.log('Download stdout:', stdout);
      if (stderr) console.log('Download stderr:', stderr);
    } catch (downloadError: any) {
      console.error('Download error:', downloadError);
      console.error('Download error stdout:', downloadError.stdout);
      console.error('Download error stderr:', downloadError.stderr);
      
      // Try alternative format if the first attempt fails
      console.log('Trying alternative format...');
      const alternativeCommand = `yt-dlp --cookies-from-browser chrome -f "best" --no-playlist -o "${tempVideoPath}" "${videoUrl}"`;
      console.log('Alternative download command:', alternativeCommand);
      
      try {
        const { stdout, stderr } = await execAsync(alternativeCommand);
        console.log('Alternative download stdout:', stdout);
        if (stderr) console.log('Alternative download stderr:', stderr);
      } catch (alternativeError: any) {
        console.error('Alternative download error:', alternativeError);
        console.error('Alternative download stdout:', alternativeError.stdout);
        console.error('Alternative download stderr:', alternativeError.stderr);
        throw new Error(`Failed to download video: ${alternativeError.message}`);
      }
    }
    
    // Check if file exists and get its size
    if (!fs.existsSync(tempVideoPath)) {
      throw new Error('Downloaded file not found');
    }

    const stats = fs.statSync(tempVideoPath);
    console.log('Downloaded file size:', stats.size, 'bytes');

      if (stats.size === 0) {
        throw new Error('Downloaded file is empty');
    }

    // Upload video to Dropbox with retry logic
    console.log('Uploading video to Dropbox...');
    const videoContent = await fs.promises.readFile(tempVideoPath);
    
    try {
      await dbx.filesUpload({
        path: `/videos/${videoFilename}`,
        contents: videoContent,
        mode: { '.tag': 'add' }
      });
      console.log('Video uploaded successfully');
    } catch (uploadError: any) {
      if (uploadError.status === 409) {
        // If file exists, try with a new timestamp
        const newTimestamp = new Date().getTime();
        const newVideoFilename = `${safeTitle}_${newTimestamp}.mp4`;
        const newMetadataFilename = `${safeTitle}_${newTimestamp}.json`;
        const newThumbnailFilename = `${safeTitle}_${newTimestamp}.jpg`;
        
        console.log('File exists, trying with new filename:', newVideoFilename);
        
        await dbx.filesUpload({
          path: `/videos/${newVideoFilename}`,
          contents: videoContent,
          mode: { '.tag': 'add' }
        });
        console.log('Video uploaded successfully with new filename');
        
        // Update filenames for metadata and thumbnail
        videoFilename = newVideoFilename;
        metadataFilename = newMetadataFilename;
        thumbnailFilename = newThumbnailFilename;
      } else {
        throw uploadError;
      }
    }

    // Upload metadata to Dropbox
    console.log('Uploading metadata to Dropbox...');
    await dbx.filesUpload({
      path: `/videos/${metadataFilename}`,
      contents: JSON.stringify(metadata, null, 2),
      mode: { '.tag': 'add' }
    });
    console.log('Metadata uploaded successfully');

    // Download and upload thumbnail
    console.log('Downloading and uploading thumbnail...');
    const thumbnailResponse = await fetch(metadata.thumbnail);
    const thumbnailBuffer = Buffer.from(await thumbnailResponse.arrayBuffer());
    await dbx.filesUpload({
      path: `/videos/${thumbnailFilename}`,
      contents: thumbnailBuffer,
      mode: { '.tag': 'add' }
    });
    console.log('Thumbnail uploaded successfully');

    // Clean up temporary files
    try {
      await fs.promises.unlink(tempVideoPath);
    } catch (error) {
      console.error('Error cleaning up temporary video file:', error);
    }

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Error storing video:', error);
    return res.status(500).json({ 
      error: error.message || 'Failed to store video',
      details: error.stack
    });
  }
}

async function streamToBuffer(stream: stream.Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    stream.on('error', (err) => reject(err));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
} 