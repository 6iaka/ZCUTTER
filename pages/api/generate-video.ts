import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import OpenAI from 'openai';

const execAsync = promisify(exec);

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

interface VideoSegment {
  timestamp: string;
  caption: string;
}

async function analyzeVideoContent(videoPath: string): Promise<{ timestamps: number[], captions: string[] }> {
  try {
    // Get video duration using ffprobe
    const { stdout: durationOutput } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`);
    const duration = parseFloat(durationOutput);
    
    // If video is less than 60 seconds, use the whole video
    if (duration <= 60) {
      return {
        timestamps: [0],
        captions: ['Full video clip']
      };
    }

    // For longer videos, create segments at 0%, 33%, and 66% of the duration
    const timestamps = [
      0,
      Math.floor(duration * 0.33),
      Math.floor(duration * 0.66)
    ];

    // Generate captions based on timestamps
    const captions = timestamps.map((timestamp, index) => {
      const minutes = Math.floor(timestamp / 60);
      const seconds = timestamp % 60;
      return `Clip ${index + 1} - ${minutes}:${seconds.toString().padStart(2, '0')}`;
    });

    return { timestamps, captions };
  } catch (error) {
    console.error('Error analyzing video:', error);
    throw error;
  }
}

async function createTikTokClip(
  inputPath: string,
  outputPath: string,
  startTime: number,
  duration: number,
  caption: string
): Promise<{ actualDuration: number }> {
  try {
    // Get actual video duration using ffprobe
    const { stdout: durationOutput } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputPath}"`);
    const totalDuration = parseFloat(durationOutput);
    
    // Ensure we don't exceed video length
    const actualDuration = Math.min(duration, totalDuration - startTime);
    
    // Create a temporary file for the caption
    const captionPath = path.join(path.dirname(outputPath), 'caption.srt');
    await fs.promises.writeFile(captionPath, `1\n00:00:00,000 --> 00:00:${actualDuration.toFixed(3)},000\n${caption}`);

    // Generate the clip with captions, audio, and TikTok-optimized settings
    await execAsync(
      `ffmpeg -i "${inputPath}" -ss ${startTime} -t ${actualDuration} ` +
      `-vf "subtitles=${captionPath}:force_style='FontName=Arial,FontSize=24,PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,Outline=1'" ` +
      `-c:v libx264 -preset fast -crf 23 ` +
      `-c:a aac -b:a 128k ` +
      `-vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2" ` +
      `"${outputPath}"`
    );

    // Verify the output duration
    const { stdout: outputDuration } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${outputPath}"`);
    const finalDuration = parseFloat(outputDuration);
    
    if (Math.abs(finalDuration - actualDuration) > 1) {
      throw new Error(`Duration mismatch: expected ${actualDuration}s, got ${finalDuration}s`);
    }

    return { actualDuration };
  } catch (error) {
    console.error('Error creating TikTok clip:', error);
    throw error;
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId } = req.query;

  if (!videoId || typeof videoId !== 'string') {
    return res.status(400).json({ error: 'Missing video ID' });
  }

  const openaiKey = process.env.OPENAI_API_KEY;

  if (!openaiKey) {
    return res.status(401).json({ error: 'OpenAI API key is required' });
  }

  try {
    const dbx = await getDropboxClient();
    console.log('Starting video generation for ID:', videoId);
    
    // List all files in the videos directory first
    const listResponse = await dbx.filesListFolder({
      path: '/videos',
      include_media_info: true,
    });
    
    console.log('Files in /videos directory:', listResponse.result.entries.map(e => e.name));

    // First try to find the JSON file directly
    const jsonFiles = listResponse.result.entries.filter(entry => entry.name.endsWith('.json'));
    console.log('Found JSON files:', jsonFiles.map(f => f.name));

    let metadata = null;
    let metadataFile = null;

    // Try to find the metadata file by reading each JSON file
    for (const file of jsonFiles) {
      try {
        const content = await dbx.filesDownload({
          path: file.path_display!
        });
        const fileBinary = (content.result as any).fileBinary;
        if (!fileBinary) continue;

        const fileMetadata = JSON.parse(Buffer.from(fileBinary).toString());
        console.log(`Checking file ${file.name} for videoId ${videoId}:`, fileMetadata);

        if (fileMetadata.videoId === videoId) {
          metadata = fileMetadata;
          metadataFile = file;
          break;
        }
      } catch (error) {
        console.error(`Error reading file ${file.name}:`, error);
        continue;
      }
    }

    if (!metadata || !metadataFile) {
      console.error('No matching metadata found for videoId:', videoId);
      return res.status(404).json({ 
        error: 'Video not found',
        details: `No metadata found for video ID: ${videoId}`
      });
    }

    console.log('Found matching metadata:', metadata);
    console.log('Metadata file:', metadataFile.path_display);

    // Find the video file by searching for files with the same base name
    const videoFiles = listResponse.result.entries.filter(entry => 
      entry.name.startsWith(metadata.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()) && 
      entry.name.endsWith('.mp4')
    );

    if (videoFiles.length === 0) {
      console.error('No matching video file found for metadata:', metadata);
      return res.status(404).json({ 
        error: 'Video file not found',
        details: `No video file found for metadata: ${metadata.title}`
      });
    }

    // Use the most recent video file
    const videoFile = videoFiles[videoFiles.length - 1];
    console.log('Found video file:', videoFile.path_display);

    try {
      const videoContent = await dbx.filesDownload({ path: videoFile.path_display! });
      console.log('Video downloaded successfully');
      
      // Create temporary directory
      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'video-'));
      console.log('Created temp directory:', tempDir);
      
      const inputPath = path.join(tempDir, 'input.mp4');
      const outputPath = path.join(tempDir, 'output.mp4');

      // Save the video file
      const videoBinary = (videoContent.result as any).fileBinary;
      if (!videoBinary) {
        throw new Error('Failed to read video file');
      }
      await fs.promises.writeFile(inputPath, Buffer.from(videoBinary));
      console.log('Video saved to temp file:', inputPath);

      // Analyze video content
      console.log('Starting video content analysis...');
      const { timestamps, captions } = await analyzeVideoContent(inputPath);
      console.log('Analysis results:', { timestamps, captions });

      // Create TikTok clips for each identified segment
      const generatedClips = [];
      for (let i = 0; i < timestamps.length; i++) {
        console.log(`Processing clip ${i + 1}/${timestamps.length}...`);
        const clipOutputPath = path.join(tempDir, `clip_${i}.mp4`);
        const { actualDuration } = await createTikTokClip(
          inputPath,
          clipOutputPath,
          timestamps[i],
          30, // 30 seconds duration
          captions[i]
        );
        console.log(`Clip ${i + 1} created at:`, clipOutputPath);

        // Upload the clip to Dropbox with a unique timestamp
        const clipContent = await fs.promises.readFile(clipOutputPath);
        const timestamp = new Date().getTime();
        const clipTitle = `${metadata.title}_tiktok_${timestamp}_${i + 1}`;
        const clipPath = `/videos/${clipTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
        
        try {
          console.log(`Uploading clip ${i + 1} to Dropbox...`);
          
          // Create metadata for the clip
          const clipMetadata = {
            title: clipTitle,
            channel: metadata.channel,
            videoId: metadata.videoId,
            downloadedAt: new Date().toISOString(),
            thumbnail: metadata.thumbnail,
            duration: actualDuration,
            duration_string: `${Math.floor(actualDuration / 60)}:${(actualDuration % 60).toString().padStart(2, '0')}`,
            viewCount: metadata.viewCount || '0',
            publishedAt: metadata.publishedAt || metadata.downloadedAt,
            isGenerated: true,
            originalVideoId: metadata.videoId,
            caption: captions[i],
            timestamp: timestamps[i],
            startTime: timestamps[i],
            endTime: timestamps[i] + actualDuration
          };

          try {
            await dbx.filesUpload({
              path: clipPath,
              contents: clipContent,
              mode: { '.tag': 'add' }
            });
            console.log(`Clip ${i + 1} uploaded successfully`);

            const metadataPath = clipPath.replace('.mp4', '.json');
            await dbx.filesUpload({
              path: metadataPath,
              contents: JSON.stringify(clipMetadata, null, 2),
              mode: { '.tag': 'add' }
            });
            console.log(`Metadata for clip ${i + 1} uploaded successfully`);

            generatedClips.push({
              path: clipPath,
              caption: captions[i],
              timestamp: timestamps[i]
            });
          } catch (uploadError: any) {
            console.error(`Error uploading clip ${i + 1}:`, uploadError);
            if (uploadError.status === 409) {
              // If file already exists, try with a new timestamp
              const newTimestamp = new Date().getTime();
              const newClipTitle = `${metadata.title}_tiktok_${newTimestamp}_${i + 1}`;
              const newClipPath = `/videos/${newClipTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
              
              await dbx.filesUpload({
                path: newClipPath,
                contents: clipContent,
                mode: { '.tag': 'add' }
              });
              console.log(`Clip ${i + 1} uploaded successfully with new path`);

              const newMetadataPath = newClipPath.replace('.mp4', '.json');
              await dbx.filesUpload({
                path: newMetadataPath,
                contents: JSON.stringify(clipMetadata, null, 2),
                mode: { '.tag': 'add' }
              });
              console.log(`Metadata for clip ${i + 1} uploaded successfully with new path`);

              generatedClips.push({
                path: newClipPath,
                caption: captions[i],
                timestamp: timestamps[i]
              });
            } else {
              throw uploadError;
            }
          }
        } catch (uploadError) {
          console.error(`Error uploading clip ${i + 1}:`, uploadError);
          // Continue with other clips even if one fails
        }
      }

      // Clean up temporary files
      console.log('Cleaning up temporary files...');
      await fs.promises.rm(tempDir, { recursive: true, force: true });

      if (generatedClips.length === 0) {
        console.error('No clips were successfully generated and uploaded');
        return res.status(500).json({ 
          error: 'Failed to generate any clips',
          details: 'No clips were successfully generated and uploaded'
        });
      }

      console.log('Successfully generated clips:', generatedClips);
      res.status(200).json({ 
        success: true,
        message: 'TikTok clips generated successfully',
        clips: generatedClips
      });
    } catch (error) {
      console.error('Error processing video:', error);
      res.status(500).json({ 
        error: 'Failed to process video',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  } catch (error) {
    console.error('Error generating TikTok clips:', error);
    res.status(500).json({ 
      error: 'Failed to generate TikTok clips',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 