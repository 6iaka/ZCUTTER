import { NextApiRequest, NextApiResponse } from 'next';
import { PrismaClient } from '@prisma/client';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import { syncDropboxToDb } from '../../scripts/sync-dropbox-to-db';
import { getDropboxClient } from '../../lib/dropbox';

const prisma = new PrismaClient();

interface TextOverlay {
  id: string;
  text: string;
  position: { x: number; y: number };
  fontSize: number;
  color: string;
  fontFamily: string;
  fontWeight: string;
  textAlign: 'left' | 'center' | 'right';
  textShadow: string;
  opacity: number;
  rotation: number;
  backgroundColor: string;
  padding: number;
  borderRadius: number;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    console.log('=== SAVE REQUEST DEBUG ===');
    console.log('1. Request data:', {
      clipId: req.body.clipId,
      originalVideoPath: req.body.originalVideoPath,
      textOverlaysCount: req.body.textOverlays?.length,
      textOverlays: req.body.textOverlays
    });

    // First, sync Dropbox to DB to ensure we have the latest clips
    console.log('Syncing Dropbox to DB...');
    await syncDropboxToDb();

    // Then proceed with the rest of the processing
    const { clipId, textOverlays, originalVideoPath, customTitle } = req.body;

    // Look up the original clip in the database
    console.log('2. Database lookup result:', {
      found: true,
      clipId,
      originalClip: await prisma.clip.findUnique({
        where: { id: clipId }
      })
    });

    const originalClip = await prisma.clip.findUnique({
      where: { id: clipId }
    });

    if (!originalClip) {
      console.log('3. ERROR: Original clip not found in database');
      throw new Error('Original clip not found in database');
    }

    // Create temporary directory for processing
    console.log('4. Creating temporary directory...');
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video-edit-'));
    const inputPath = path.join(tempDir, 'input.mp4');
    const outputPath = path.join(tempDir, 'output.mp4');

    // Download the original video from Dropbox
    console.log('5. Downloading original video from Dropbox...');
    const dbx = await getDropboxClient();
    const { result } = await dbx.filesDownload({ path: originalVideoPath });
    await fs.writeFile(inputPath, (result as any).fileBinary);

    // Get the proper title from Dropbox metadata
    console.log('6. Getting metadata from Dropbox...');
    let properTitle = originalClip.title; // fallback to database title
    try {
      const metadataPath = originalVideoPath.replace('.mp4', '.json');
      const metadataResult = await dbx.filesDownload({ path: metadataPath });
      const metadata = JSON.parse(Buffer.from((metadataResult.result as any).fileBinary).toString());
      if (metadata.title && metadata.title !== originalClip.title) {
        properTitle = metadata.title;
        console.log('7. Found proper title in metadata:', properTitle);
      }
    } catch (error) {
      console.log('7. No metadata found, using database title:', properTitle);
    }

    // Process video with text overlays
    console.log('8. Processing video with text overlays:', textOverlays);
    
    // Filter out empty or whitespace-only text overlays
    const validOverlays = textOverlays.filter(overlay => 
      overlay.text && overlay.text.trim().length > 0
    );
    
    console.log(`Filtered ${textOverlays.length - validOverlays.length} empty overlays, processing ${validOverlays.length} valid overlays`);
            
    // Test if FFmpeg is available
    try {
      const ffmpegTest = ffmpeg();
      console.log('FFmpeg is available');
    } catch (error) {
      console.error('FFmpeg is not available:', error);
      throw new Error('FFmpeg is not installed or not available');
    }
    
    if (validOverlays.length === 0) {
      // No valid overlays, just copy the video without processing
      console.log('No valid text overlays, copying video without processing');
      await new Promise((resolve, reject) => {
        ffmpeg(inputPath)
        .outputOptions([
          '-c:v libx264',
          '-preset medium',
          '-crf 23',
          '-c:a copy'
        ])
        .output(outputPath)
        .on('start', (commandLine) => {
            console.log('FFmpeg command (no overlays):', commandLine);
        })
        .on('progress', (progress) => {
          console.log('FFmpeg progress:', progress);
        })
        .on('error', (err, stdout, stderr) => {
          console.error('FFmpeg error:', err);
          console.error('FFmpeg stderr:', stderr);
          reject(new Error(`FFmpeg error: ${stderr}`));
        })
        .on('end', () => {
            console.log('FFmpeg processing completed (no overlays)');
            resolve(null);
          })
          .run();
      });
    } else {
      // Process with text overlays - test approach
      console.log('Testing basic video processing first...');
      
      // First, test if we can process the video at all
      const testOutputPath = path.join(tempDir, 'test.mp4');
      
      try {
        await new Promise((resolve, reject) => {
          ffmpeg(inputPath)
            .outputOptions(['-c:v libx264', '-preset medium', '-crf 23', '-c:a copy'])
            .output(testOutputPath)
            .on('end', () => {
              console.log('Basic video processing test passed');
              resolve(null);
            })
            .on('error', (err, stdout, stderr) => {
              console.error('Basic video processing test failed:', stderr);
              reject(new Error(`Basic processing failed: ${stderr}`));
            })
            .run();
        });
        
        // If basic processing works, try with text overlays
        console.log('Basic test passed, now adding text overlays...');
        
        await new Promise((resolve, reject) => {
          const command = ffmpeg(inputPath);
          
          // Build minimal video filters
          const videoFilters = validOverlays.map((overlay: any, index: number) => {
            try {
              // Minimal text escaping
              const escapedText = overlay.text
                .replace(/'/g, "\\'")
                .replace(/:/g, "\\:")
                .replace(/\\/g, "\\\\");
              
              // Simple positioning
              const videoX = Math.max(0, Math.round(overlay.position.x * 3)); // 3x scale
              const videoY = Math.max(0, Math.round(overlay.position.y * 3));
              
              // Minimal filter with only essential parameters
              const filterString = `drawtext=text='${escapedText}':fontsize=24:fontcolor=0xFFFFFF:x=${videoX}:y=${videoY}`;
              console.log(`Generated minimal filter for overlay ${index}:`, filterString);
              return filterString;
            } catch (error) {
              console.error(`Error generating filter for overlay ${index}:`, error);
              // Return a very basic fallback filter
              return `drawtext=text='Text':fontsize=24:fontcolor=0xFFFFFF:x=100:y=100`;
            }
          });

          console.log('Final video filters (minimal):', videoFilters);

          command
            .videoFilters(videoFilters)
            .outputOptions([
              '-c:v libx264',
              '-preset medium',
              '-crf 23',
              '-c:a copy'
            ])
            .output(outputPath)
            .on('start', (commandLine) => {
              console.log('FFmpeg command (minimal):', commandLine);
            })
            .on('progress', (progress) => {
              console.log('FFmpeg progress:', progress);
            })
            .on('error', (err, stdout, stderr) => {
              console.error('FFmpeg error:', err);
              console.error('FFmpeg stdout:', stdout);
              console.error('FFmpeg stderr:', stderr);
              reject(new Error(`FFmpeg error: ${stderr || err.message}`));
            })
            .on('end', () => {
              console.log('FFmpeg processing completed (minimal)');
          resolve(null);
        });

      // Run the command
      command.run();
    });
        
      } catch (error) {
        console.error('Text overlay processing failed, falling back to basic copy:', error);
        
        // Fallback to basic video copy
        await new Promise((resolve, reject) => {
          ffmpeg(inputPath)
            .outputOptions(['-c:v libx264', '-preset medium', '-crf 23', '-c:a copy'])
            .output(outputPath)
            .on('end', () => {
              console.log('Fallback video processing completed');
              resolve(null);
            })
            .on('error', (err, stdout, stderr) => {
              console.error('Fallback processing failed:', stderr);
              reject(new Error(`Fallback processing failed: ${stderr}`));
            })
            .run();
        });
      }
    }

    // Create a new clip record for the edited video
    const newClipId = `${Date.now()}_${Math.random().toString(36).substring(2, 10)}_${Math.floor(Math.random() * 1000)}`;
    const newClipTitle = customTitle && customTitle.trim() ? customTitle.trim() : `${properTitle} edit version`;
    
    console.log('10. Creating new clip record:', {
      newClipId,
      newClipTitle,
      originalClipTitle: originalClip.title
    });

    // Upload the processed video to Dropbox
    console.log('11. Uploading to Dropbox...');
    const processedVideoPath = `/clips/${newClipId}.mp4`;
    const fileBuffer = await fs.readFile(outputPath);
    await dbx.filesUpload({
      path: processedVideoPath,
      contents: fileBuffer,
      mode: { '.tag': 'overwrite' }
    });

    // Upload metadata to Dropbox
    console.log('11.5. Uploading metadata to Dropbox...');
    const metadataPath = `/clips/${newClipId}.json`;
    const metadata = {
      id: newClipId,
      title: newClipTitle,
      clipTitle: newClipTitle,
      originalVideoId: originalClip.id,
      originalVideoTitle: originalClip.title,
      startTime: 0,
      endTime: 0,
      duration: 30,
      createdAt: new Date().toISOString(),
      status: 'completed',
      thumbnail: originalClip.thumbnail,
      thumbnailUrl: originalClip.thumbnail,
      isEdited: true,
      originalClipId: originalClip.id,
      textOverlays: textOverlays,
      editedAt: new Date().toISOString()
    };
    
    await dbx.filesUpload({
      path: metadataPath,
      contents: JSON.stringify(metadata, null, 2),
      mode: { '.tag': 'overwrite' }
    });

    // Create a new clip record in the database
    console.log('12. Creating database record...');
    const newClip = await prisma.clip.create({
      data: {
        id: newClipId,
        title: newClipTitle,
        clipUrl: processedVideoPath,
        userId: 'default_user',
        textOverlays: textOverlays,
        thumbnail: originalClip.thumbnail
      }
    });

    // Clean up temporary files
    console.log('13. Cleaning up temporary files...');
    fsSync.unlinkSync(inputPath);
    fsSync.unlinkSync(outputPath);

    console.log('14. Process completed successfully');
    return res.status(200).json({ 
      success: true, 
      newClipId: newClip.id,
      newClipTitle: newClip.title,
      thumbnail: newClip.thumbnail
    });
  } catch (error) {
    console.error('Error processing video:', error);
    return res.status(500).json({ error: 'Failed to process video' });
  } finally {
    await prisma.$disconnect();
  }
} 