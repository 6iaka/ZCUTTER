import type { NextApiRequest, NextApiResponse } from 'next';
import { execAsync } from '../../utils/ffmpeg';
import path from 'path';
import fs from 'fs';
import { Dropbox } from 'dropbox';
import { getDropboxClient } from '../../lib/dropbox';

interface Video {
  id: string;
  title: string;
  dropboxUrl: string;
  category: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  console.log('Generate API called with method:', req.method);
  console.log('Query parameters:', req.query);
  console.log('Request headers:', req.headers);

  if (req.method !== 'POST') {
    console.log('Method not allowed:', req.method);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId, title } = req.body;
  console.log('Received request:', { videoId, title, body: req.body });

  if (!videoId) {
    console.error('No videoId provided in request body');
    return res.status(400).json({ error: 'Video ID is required' });
  }

  try {
    const dbx = await getDropboxClient();

    // List all files in the videos directory
    console.log('Listing files in /videos directory...');
    const listResponse = await dbx.filesListFolder({
      path: '/videos',
      include_media_info: true,
    });

    console.log('Found files:', listResponse.result.entries.map(e => ({
      name: e.name,
      path: e.path_display
    })));

    // Find the video file by looking for the base name
    const videoFiles = await Promise.all(
      listResponse.result.entries.map(async (entry) => {
        if (!entry.name.endsWith('.mp4')) return null;
        const baseName = entry.name.replace('.mp4', '');
        console.log('Checking file:', {
          name: entry.name,
          baseName: baseName,
          videoId: videoId,
        });

        // First try exact match with base name
        if (baseName === videoId) {
          console.log('Found exact match with base name:', baseName);
          return entry;
        }

        // Then try to get metadata to check videoId
        try {
          const metadataPath = `/videos/${baseName}.json`;
          const metadataResponse = await dbx.filesDownload({
            path: metadataPath,
          });
          const metadata = JSON.parse(
            Buffer.from((metadataResponse.result as any).fileBinary).toString()
          );
          const fileVideoId = metadata.videoId || baseName;
          console.log('Checking metadata:', {
            fileVideoId,
            videoId,
            matches: fileVideoId === videoId
          });
          return fileVideoId === videoId ? entry : null;
        } catch (error) {
          // If no metadata, skip this file
          console.log('No metadata found for:', baseName);
          return null;
        }
      })
    );

    const videoFile = videoFiles.find(file => file !== null);

    console.log('Looking for video file:', {
      videoId,
      found: !!videoFile,
      fileName: videoFile?.name,
      filePath: videoFile?.path_display
    });

    if (!videoFile || !videoFile.path_display) {
      console.error('Video file not found in directory listing');
      return res.status(404).json({ 
        error: 'Source video not found',
        details: `Could not find video with ID: ${videoId}`,
        availableFiles: listResponse.result.entries.map(e => e.name)
      });
    }

    const videoPath = videoFile.path_display;
    const metadataPath = videoPath.replace('.mp4', '.json');

    // Try to get metadata
    let metadata: any = {
      title: title || 'Untitled Video',
      createdAt: new Date().toISOString(),
    };

    try {
      const metadataResponse = await dbx.filesDownload({
        path: metadataPath,
      });
      metadata = {
        ...metadata,
        ...JSON.parse(Buffer.from((metadataResponse.result as any).fileBinary).toString())
      };
      console.log('Found and loaded metadata:', metadata);
    } catch (error) {
      console.log('No metadata file found, using default metadata');
    }

    // Download the video file to process locally
    console.log('Downloading video for processing...');
    const videoResponse = await dbx.filesDownload({ path: videoPath });
    const videoBuffer = (videoResponse.result as any).fileBinary;

    // Create temporary directory for processing
    const tempDir = await fs.promises.mkdtemp(path.join(process.cwd(), 'temp-'));
    const inputPath = path.join(tempDir, 'input.mp4');
    
    // Save the video file locally
    await fs.promises.writeFile(inputPath, videoBuffer);

    // Get video duration using ffprobe
    const { stdout: durationOutput } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputPath}"`);
    const totalDuration = parseFloat(durationOutput);
    console.log('Video duration:', totalDuration, 'seconds');

    // Generate 3 random clips
    const clips = [];
    const clipDuration = 45; // 45 seconds per clip
    
    for (let i = 1; i <= 3; i++) {
      // Generate random start time, ensuring we don't exceed video length
      const maxStartTime = Math.max(0, totalDuration - clipDuration);
      const startTime = Math.random() * maxStartTime;
      
      // Ensure actual duration doesn't exceed video length
      const actualDuration = Math.min(clipDuration, totalDuration - startTime);
      
      if (actualDuration < 30) {
        console.log(`Skipping clip ${i} - duration too short: ${actualDuration}s`);
        continue;
      }

      const clipId = `${Date.now()}_${Math.random().toString(36).substring(2, 10)}_${i}`;
      const outputPath = path.join(tempDir, `clip_${i}.mp4`);
      
      console.log(`Generating clip ${i}:`, {
        clipId,
        startTime,
        duration: actualDuration,
        outputPath
      });

      // Generate the clip with vertical TikTok format (9:16 aspect ratio) and 40% zoom
      await execAsync(
        `ffmpeg -i "${inputPath}" -ss ${startTime} -t ${actualDuration} ` +
        `-vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,scale=1512:2688,crop=1080:1920:(iw-1080)/2:(ih-1920)/2" ` +
        `-c:v libx264 -preset fast -crf 23 ` +
        `-c:a aac -b:a 128k ` +
        `"${outputPath}"`
      );

      // Upload the clip to Dropbox
      const clipPath = `/clips/${clipId}.mp4`;
      const clipBuffer = await fs.promises.readFile(outputPath);
      
      await dbx.filesUpload({
        path: clipPath,
        contents: clipBuffer,
        mode: { '.tag': 'overwrite' }
      });

      // Create metadata for the clip
      const clipMetadata = {
        id: clipId,
        title: `Clip ${i} - ${metadata.title}`,
        originalVideoId: videoId,
        originalVideoTitle: metadata.title,
        startTime: startTime,
        endTime: startTime + actualDuration,
        duration: actualDuration,
        createdAt: new Date().toISOString(),
        status: 'completed',
        clipTitle: `Clip ${i} - ${metadata.title}`,
        thumbnail: metadata.thumbnail || '',
      isGenerated: true,
        generatedAt: new Date().toISOString()
      };

      // Upload metadata
      const metadataPath = `/clips/${clipId}.json`;
      await dbx.filesUpload({
        path: metadataPath,
        contents: JSON.stringify(clipMetadata, null, 2),
        mode: { '.tag': 'overwrite' }
      });

      clips.push({
        id: clipId,
        title: clipMetadata.title,
        duration: actualDuration,
        startTime: startTime
      });

      console.log(`Clip ${i} uploaded successfully:`, clipId);
      }

    // Clean up temporary files
    await fs.promises.rm(tempDir, { recursive: true, force: true });

    return res.status(200).json({
      success: true,
      clips: clips,
      message: `Generated ${clips.length} TikTok clips successfully`,
    });
  } catch (error) {
    console.error('Error generating video:', error);
    return res.status(500).json({
      error: 'Failed to generate video',
      details: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
}

// Helper function to get video information
async function getVideoInfo(videoId: string) {
  console.log('Getting video info for ID:', videoId);
  try {
    // Get video information from Dropbox
    const dbx = new Dropbox({
      accessToken: process.env.DROPBOX_ACCESS_TOKEN,
    });

    console.log('Searching for video in Dropbox...');
    // Search for the video metadata file
    const searchResponse = await dbx.filesSearch({
      query: videoId,
      path: '/videos'
    });

    console.log('Dropbox search response:', {
      matches: searchResponse.result.matches.length,
      matchesDetails: searchResponse.result.matches.map(m => ({
        name: m.metadata.name,
        path: m.metadata.path_display
      }))
    });

    if (!searchResponse.result.matches.length) {
      console.error('No matches found in Dropbox for video ID:', videoId);
      throw new Error('Video not found');
    }

    // Find the metadata file
    const metadataFile = searchResponse.result.matches.find(
      match => match.metadata.name.endsWith('.json')
    );

    if (!metadataFile || !metadataFile.metadata.path_display) {
      console.error('No metadata file found for video ID:', videoId);
      throw new Error('Video metadata not found');
    }

    console.log('Found metadata file:', metadataFile.metadata.path_display);

    // Read metadata
    const metadataContent = await dbx.filesDownload({
      path: metadataFile.metadata.path_display
    });

    const metadata = JSON.parse(
      Buffer.from((metadataContent.result as any).fileBinary).toString()
    );

    console.log('Parsed metadata:', metadata);

    // Get the video file
    const videoFile = searchResponse.result.matches.find(
      match => match.metadata.name.endsWith('.mp4')
    );

    if (!videoFile || !videoFile.metadata.path_display) {
      console.error('No video file found for video ID:', videoId);
      throw new Error('Video file not found');
    }

    console.log('Found video file:', videoFile.metadata.path_display);

    // Get a temporary link for the video
    const tempLinkResponse = await dbx.filesGetTemporaryLink({
      path: videoFile.metadata.path_display
    });

    console.log('Generated temporary link for video');

    return {
      id: videoId,
      title: metadata.title,
      dropboxUrl: tempLinkResponse.result.link,
      category: metadata.category
    };
  } catch (error) {
    console.error('Error in getVideoInfo:', error);
    throw error;
  }
}

// Helper function to save clip information
async function saveClipInfo(clipInfo: any) {
  console.log('Saving clip info:', clipInfo);
  try {
    const dbx = new Dropbox({
      accessToken: process.env.DROPBOX_ACCESS_TOKEN,
    });

    // Extract the ID from the clip's filename
    const clipId = clipInfo.filename.replace('.mp4', '');
    const metadataPath = `/clips/${clipId}.json`;
    const metadataContent = JSON.stringify(clipInfo, null, 2);
    console.log('Saving metadata to path:', metadataPath);
    console.log('Metadata content:', metadataContent);

    // Upload with overwrite mode
    const uploadResponse = await dbx.filesUpload({
      path: metadataPath,
      contents: metadataContent,
      mode: { '.tag': 'overwrite' },
    });
    console.log('Metadata upload response:', uploadResponse);

    // Verify the file was uploaded
    try {
      const checkResponse = await dbx.filesGetMetadata({
        path: metadataPath,
      });
      console.log('Verified metadata file exists:', checkResponse.result);
    } catch (error) {
      console.error('Failed to verify metadata file:', error);
      throw error;
    }

    return clipInfo;
  } catch (error) {
    console.error('Error saving clip info:', error);
    throw error;
  }
}

function generateContextualTitle(
  videoTitle: string,
  category: string,
  clipNumber: number,
  totalClips: number,
  context: { mainTopic: string; keyMoments: string[]; sentiment: string },
  segment: any
): string {
  // Remove common prefixes and clean up the title
  const cleanTitle = videoTitle
    .replace(/^\[.*?\]\s*/, '')
    .replace(/^\(.*?\)\s*/, '')
    .replace(/^[A-Za-z0-9\s]+:\s*/, '')
    .trim();

  // Split into words and capitalize first letter of each word
  const words = cleanTitle.split(/\s+/);
  const capitalizedWords = words.map(word => 
    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  );

  // Get relevant moment for this segment if available
  const segmentMoment = context.keyMoments[clipNumber - 1] || '';
  
  // Create a title based on the category, content, and context
  let title = '';
  const categoryLower = (category || 'entertainment').toLowerCase();
  
  // Add sentiment-based prefix
  const sentimentPrefix = context.sentiment === 'positive' ? '🔥' : 
                         context.sentiment === 'negative' ? '😱' : '🎬';
  
  switch (categoryLower) {
    case 'gaming':
      title = `${sentimentPrefix} ${segmentMoment || capitalizedWords.slice(0, 3).join(' ')}`;
      break;
    case 'music':
      title = `🎵 ${segmentMoment || capitalizedWords.slice(0, 3).join(' ')}`;
      break;
    case 'sports':
      title = `⚽ ${segmentMoment || capitalizedWords.slice(0, 3).join(' ')}`;
      break;
    case 'tech':
      title = `💻 ${segmentMoment || capitalizedWords.slice(0, 3).join(' ')}`;
      break;
    case 'entertainment':
      title = `${sentimentPrefix} ${segmentMoment || capitalizedWords.slice(0, 3).join(' ')}`;
      break;
    default:
      title = `${sentimentPrefix} ${segmentMoment || capitalizedWords.slice(0, 3).join(' ')}`;
  }

  // Add a clip number if there are multiple clips
  if (totalClips > 1) {
    title += ` (Part ${clipNumber})`;
  }

  return title;
} 