import { NextApiRequest, NextApiResponse } from 'next';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import { PrismaClient } from '@prisma/client';
import { getDropboxClient } from '../../lib/dropbox';
import { syncDropboxToDb } from '../../scripts/sync-dropbox-to-db';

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
    console.log('=== SIMPLE VIDEO PROCESSING ===');
    const { clipId, textOverlays, originalVideoPath, customTitle } = req.body;

    console.log('Request data:', { clipId, originalVideoPath, customTitle, overlayCount: textOverlays?.length });

    // Sync Dropbox to DB
    await syncDropboxToDb();

    // Look up the original clip
    const originalClip = await prisma.clip.findUnique({
      where: { id: clipId }
    });

    if (!originalClip) {
      throw new Error('Original clip not found in database');
    }

    // Create temporary directory
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video-edit-'));
    const inputPath = path.join(tempDir, 'input.mp4');
    const outputPath = path.join(tempDir, 'output.mp4');

    // Download the original video from Dropbox
    console.log('Downloading video from Dropbox path:', originalVideoPath);
    const dbx = await getDropboxClient();
    
    try {
      const { result } = await dbx.filesDownload({ path: originalVideoPath });
      console.log('Dropbox download successful, file size:', (result as any).fileBinary?.length);
      await fs.writeFile(inputPath, (result as any).fileBinary);
    } catch (error) {
      console.error('Dropbox download failed:', error);
      throw new Error(`Failed to download video from Dropbox: ${(error as Error).message}`);
    }

    // Filter out empty text overlays
    const validOverlays = textOverlays.filter((overlay: TextOverlay) => 
      overlay.text && overlay.text.trim().length > 0
    );

    console.log(`Processing ${validOverlays.length} valid overlays out of ${textOverlays.length} total`);

    // Process video
    await new Promise((resolve, reject) => {
      const command = ffmpeg(inputPath);

      if (validOverlays.length > 0) {
        // Add text overlays
        const filters: string[] = [];
        
        validOverlays.forEach((overlay: TextOverlay, index: number) => {
          // Scale coordinates from editor to video
          const scaleX = 1080 / 360;
          const scaleY = 1920 / 640;
          const baseX = Math.round(overlay.position.x * scaleX);
          const baseY = Math.round(overlay.position.y * scaleY);
          
          // Scale font size from editor to video
          const videoFontSize = Math.max(12, Math.round(overlay.fontSize * (1080 / 360) * 0.8));
          
          // Use the overlay's color if available, otherwise default to white
          const fontColor = overlay.color && overlay.color.startsWith('#') 
            ? overlay.color.replace('#', '0x') 
            : '0xFFFFFF';
          
          // Split text by newlines and create a filter for each line
          const textLines = overlay.text.split('\n');
          textLines.forEach((line, lineIndex) => {
            if (line.trim()) { // Only add non-empty lines
              const escapedText = line.replace(/'/g, "\\'").replace(/:/g, "\\:");
              const lineY = baseY + (lineIndex * videoFontSize * 1.2); // Add spacing between lines
              
              const filterString = `drawtext=text='${escapedText}':fontsize=${videoFontSize}:fontcolor=${fontColor}:x=${baseX}:y=${lineY}`;
              console.log(`Overlay ${index}, line ${lineIndex}: "${line}" -> font size ${videoFontSize}, position (${baseX},${lineY})`);
              
              filters.push(filterString);
            }
          });
        });

        command.videoFilters(filters);
      }

      command
        .outputOptions(['-c:v libx264', '-preset medium', '-crf 23', '-c:a copy'])
        .output(outputPath)
        .on('start', (commandLine) => {
          console.log('FFmpeg command:', commandLine);
        })
        .on('progress', (progress) => {
          console.log('FFmpeg progress:', progress);
        })
        .on('error', (err, stdout, stderr) => {
          console.error('FFmpeg error:', err);
          console.error('FFmpeg stderr:', stderr);
          reject(new Error(`FFmpeg error: ${stderr || err.message}`));
        })
        .on('end', () => {
          console.log('FFmpeg processing completed');
          resolve(null);
        })
        .run();
    });

    // Create new clip record
    const newClipId = `${Date.now()}_${Math.random().toString(36).substring(2, 10)}_${Math.floor(Math.random() * 1000)}`;
    const newClipTitle = customTitle && customTitle.trim() ? customTitle.trim() : `${originalClip.title} edit version`;

    // Upload processed video
    const processedVideoPath = `/clips/${newClipId}.mp4`;
    const fileBuffer = await fs.readFile(outputPath);
    await dbx.filesUpload({
      path: processedVideoPath,
      contents: fileBuffer,
      mode: { '.tag': 'overwrite' }
    });

    // Upload metadata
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
      textOverlays: validOverlays,
      editedAt: new Date().toISOString()
    };

    await dbx.filesUpload({
      path: metadataPath,
      contents: JSON.stringify(metadata, null, 2),
      mode: { '.tag': 'overwrite' }
    });

    // Create database record
    const newClip = await prisma.clip.create({
      data: {
        id: newClipId,
        title: newClipTitle,
        clipUrl: processedVideoPath,
        userId: 'default_user',
        textOverlays: validOverlays,
        thumbnail: originalClip.thumbnail
      }
    });

    // Clean up
    fsSync.unlinkSync(inputPath);
    fsSync.unlinkSync(outputPath);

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