import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';
import fs from 'fs';
import path from 'path';

interface TextOverlay {
  id: string;
  text: string;
  position: { x: number; y: number };
  fontSize: number;
  color: string;
  fontFamily: string;
}

interface ClipMetadata {
  id: string;
  title?: string;
  clipTitle?: string;
  originalVideoTitle?: string;
  duration?: number;
  createdAt?: string;
  status?: string;
  thumbnail?: string;
  thumbnailUrl?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { clipId, textOverlays, originalClipData } = req.body;

    if (!clipId || !textOverlays) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    console.log('Saving edited clip to Dropbox:', clipId);

    const dbx = await getDropboxClient();

    // Get the original clip file from Dropbox
    const originalClipPath = `/clips/${clipId}.mp4`;
    const originalMetadataPath = `/clips/${clipId}.json`;

    try {
      // Download the original clip
      const clipResponse = await dbx.filesDownload({ path: originalClipPath });
      const clipContent = (clipResponse.result as any).fileBinary;

      // Download the original metadata
      let originalMetadata: ClipMetadata = {
        id: clipId,
        title: 'Edited Clip',
        originalVideoTitle: 'Unknown Video',
        duration: 30,
        createdAt: new Date().toISOString(),
        status: 'completed'
      };
      try {
        const metadataResponse = await dbx.filesDownload({ path: originalMetadataPath });
        const metadataContent = Buffer.from((metadataResponse.result as any).fileBinary).toString();
        originalMetadata = { ...originalMetadata, ...JSON.parse(metadataContent) };
      } catch (error) {
        console.log('No original metadata found, using defaults');
      }

      // Create new metadata for the edited clip
      const editedClipMetadata = {
        ...originalMetadata,
        id: `${clipId}_edited`,
        title: originalMetadata.title ? `${originalMetadata.title} (Edited)` : 'Edited Clip',
        clipTitle: originalMetadata.clipTitle ? `${originalMetadata.clipTitle} (Edited)` : 'Edited Clip',
        textOverlays,
        isEdited: true,
        originalClipId: clipId,
        editedAt: new Date().toISOString(),
        thumbnail: originalMetadata.thumbnail || originalMetadata.thumbnailUrl || '',
        thumbnailUrl: originalMetadata.thumbnailUrl || originalMetadata.thumbnail || ''
      };

      // Upload the edited clip to Dropbox
      const editedClipPath = `/clips/${clipId}_edited.mp4`;
      const editedMetadataPath = `/clips/${clipId}_edited.json`;

      await dbx.filesUpload({
        path: editedClipPath,
        contents: clipContent,
        mode: { '.tag': 'overwrite' }
      });
      console.log('Edited clip uploaded to Dropbox');

      await dbx.filesUpload({
        path: editedMetadataPath,
        contents: JSON.stringify(editedClipMetadata, null, 2),
        mode: { '.tag': 'overwrite' }
      });
      console.log('Edited clip metadata uploaded to Dropbox');

      // Also save locally for the editor
      const localMetadataPath = path.join(process.cwd(), 'public', 'clips', `${clipId}.json`);
    await fs.promises.writeFile(
        localMetadataPath,
        JSON.stringify(editedClipMetadata, null, 2)
      );

      return res.status(200).json({ 
        success: true,
        editedClipId: `${clipId}_edited`,
        message: 'Edited clip saved successfully'
      });

    } catch (error: any) {
      if (error.status === 409) {
        // File already exists, try with a timestamp
        const timestamp = new Date().getTime();
        const newClipId = `${clipId}_edited_${timestamp}`;
        
        const editedClipPath = `/clips/${newClipId}.mp4`;
        const editedMetadataPath = `/clips/${newClipId}.json`;

        // Download the original clip
        const clipResponse = await dbx.filesDownload({ path: originalClipPath });
        const clipContent = (clipResponse.result as any).fileBinary;

        // Create new metadata for the edited clip
        const editedClipMetadata = {
          id: newClipId,
          title: 'Edited Clip',
          clipTitle: 'Edited Clip',
          textOverlays,
          isEdited: true,
          originalClipId: clipId,
          editedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          status: 'completed',
          duration: 30
        };

        await dbx.filesUpload({
          path: editedClipPath,
          contents: clipContent,
          mode: { '.tag': 'add' }
        });

        await dbx.filesUpload({
          path: editedMetadataPath,
          contents: JSON.stringify(editedClipMetadata, null, 2),
          mode: { '.tag': 'add' }
        });

        return res.status(200).json({ 
          success: true,
          editedClipId: newClipId,
          message: 'Edited clip saved successfully with new ID'
        });
      } else {
        throw error;
      }
    }

  } catch (error) {
    console.error('Error saving edited clip:', error);
    return res.status(500).json({ 
      error: 'Failed to save edited clip',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
} 