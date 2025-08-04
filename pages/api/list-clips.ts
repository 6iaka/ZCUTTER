import type { NextApiRequest, NextApiResponse } from 'next';
import { Dropbox } from 'dropbox';
import { getDropboxClient } from '../../lib/dropbox';

interface Clip {
  id: string;
  originalVideoId: string;
  originalVideoTitle: string;
  clipUrl: string;
  startTime: number;
  endTime: number;
  duration: number;
  createdAt: string;
  status: 'processing' | 'completed' | 'failed';
  clipTitle: string;
  title: string;
  thumbnail: string;
  filename: string;
  thumbnailUrl?: string;
  format?: string;
  dimensions?: string;
  aspectRatio?: string;
  thumbnailDimensions?: string;
  originalClipId?: string;
}

// Cache for temporary links (valid for 4 hours)
const linkCache = new Map<string, { link: string; timestamp: number }>();
const CACHE_DURATION = 4 * 60 * 60 * 1000; // 4 hours in milliseconds

async function retryWithDelay<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 1000
): Promise<T | null> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      if (error.status === 409 && attempt < maxRetries) {
        console.log(`Attempt ${attempt} failed with 409, retrying in ${delayMs}ms...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
        continue;
      }
      throw error;
    }
  }
  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    console.log('Listing clips from Dropbox...');
    
    const dbx = await getDropboxClient();

    // List all files in the clips directory
    console.log('Fetching files from Dropbox /clips directory...');
    const response = await dbx.filesListFolder({
      path: '/clips',
    });

    console.log('Dropbox response:', {
      hasEntries: !!response.result.entries,
      entryCount: response.result.entries.length,
      entries: response.result.entries.map(e => e.name)
    });
    const clips: Clip[] = [];

    // Process clips in parallel
    const clipPromises = response.result.entries
      .filter(entry => entry.name.endsWith('.mp4'))
      .map(async (entry) => {
        try {
          const clipId = entry.name.replace('.mp4', '');
          console.log('Processing clip:', clipId);

          // Get metadata and temporary link in parallel
          const [metadataResponse, tempLinkResponse] = await Promise.all([
            retryWithDelay(() => 
              dbx.filesDownload({ path: `/clips/${clipId}.json` })
            ).catch((error) => {
              console.error(`Error downloading metadata for ${clipId} after retries:`, error);
              return null;
            }),
            getCachedOrNewLink(dbx, entry.path_display!)
          ]);

          let metadata: any = null;
          if (metadataResponse) {
            const metadataContent = Buffer.from((metadataResponse.result as any).fileBinary).toString();
            console.log(`Metadata content for ${clipId}:`, metadataContent);
            try {
              metadata = JSON.parse(metadataContent);
            } catch (error) {
              console.error(`Error parsing metadata for ${clipId}:`, error);
              metadata = null;
            }
          } else {
            console.log(`No metadata found for ${clipId}, using default values`);
            metadata = {
              id: clipId,
              originalVideoId: 'unknown',
              originalVideoTitle: 'Generated Clip',
              clipTitle: 'Generated Clip',
              startTime: 0,
              endTime: 0,
              duration: 0,
              createdAt: new Date().toISOString(),
              status: 'completed'
            };
          }

          // Get thumbnail URL from clip metadata or original video metadata
          let thumbnail = metadata.thumbnailUrl || metadata.thumbnail || '';
          if (!thumbnail && metadata.originalVideoId && metadata.originalVideoId !== 'unknown') {
          try {
              console.log(`Fetching original video metadata for ${clipId}`);
              const originalVideoMetadataResponse = await retryWithDelay(() =>
                dbx.filesDownload({
              path: `/videos/${metadata.originalVideoId}.json`,
                })
              );

              if (originalVideoMetadataResponse) {
            const originalVideoMetadata = JSON.parse(
              Buffer.from((originalVideoMetadataResponse.result as any).fileBinary).toString()
            );
            thumbnail = originalVideoMetadata.thumbnail || '';
                console.log(`Found thumbnail from original video for ${clipId}:`, thumbnail);
              }
          } catch (error) {
              console.log(`Error getting original video metadata for ${clipId}, will use default thumbnail:`, error);
          }
          }

          // Calculate duration if not present
          const duration = metadata.duration || (metadata.endTime && metadata.startTime ? metadata.endTime - metadata.startTime : 30);
          console.log(`Duration for ${clipId}:`, duration);

          const processedClip = {
            id: metadata.id,
            filename: entry.name,
            title: metadata.title || metadata.clipTitle || `Clip from: ${metadata.originalVideoTitle}`,
            clipTitle: metadata.clipTitle || metadata.title || `Clip from: ${metadata.originalVideoTitle}`,
            thumbnail: metadata.thumbnail || metadata.thumbnailUrl || '',
            thumbnailUrl: metadata.thumbnailUrl || metadata.thumbnail || '',
            duration: duration,
            status: metadata.status || 'completed',
            createdAt: metadata.createdAt,
            clipUrl: tempLinkResponse,
            originalVideoTitle: metadata.originalVideoTitle,
            startTime: metadata.startTime,
            endTime: metadata.endTime,
            format: metadata.format,
            dimensions: metadata.dimensions,
            aspectRatio: metadata.aspectRatio,
            thumbnailDimensions: metadata.thumbnailDimensions,
            originalClipId: metadata.originalClipId || (metadata.id.endsWith('_edited') ? metadata.id.replace(/_edited.*/, '') : null)
          };

          console.log(`Processed clip ${clipId}:`, {
            title: processedClip.title,
            hasThumbnail: !!processedClip.thumbnail,
            hasThumbnailUrl: !!processedClip.thumbnailUrl,
            duration: processedClip.duration,
            status: processedClip.status
          });

          return processedClip;
        } catch (error) {
          console.error(`Error processing clip ${entry.name}:`, error);
          return null;
        }
      });

    // Wait for all clips to be processed
    let processedClips = (await Promise.all(clipPromises)).filter(clip => clip !== null);

    // --- Fix: Inherit thumbnail for edited clips if missing ---
    // Build a map of id -> clip for quick lookup
    const clipMap = new Map(processedClips.map(clip => [clip.id, clip]));
    processedClips = processedClips.map(clip => {
      const originalClipId = clip.originalClipId || (clip.id.endsWith('_edited') ? clip.id.replace(/_edited.*/, '') : null);
      const parent = originalClipId && clipMap.has(originalClipId) ? clipMap.get(originalClipId) : null;
      if ((!clip.thumbnail || clip.thumbnail === '') && parent) {
        return {
          ...clip,
          thumbnail: parent.thumbnail || parent.thumbnailUrl || '',
          thumbnailUrl: parent.thumbnailUrl || parent.thumbnail || ''
        };
      }
      return clip;
    });
    // --- End fix ---

    // Sort clips by creation date (newest first)
    processedClips.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    console.log('Final processed clips:', processedClips.map(clip => ({
      id: clip.id,
      title: clip.title,
      hasThumbnail: !!clip.thumbnail,
      hasThumbnailUrl: !!clip.thumbnailUrl,
      duration: clip.duration,
      status: clip.status
    })));
    
    res.status(200).json({ clips: processedClips });
  } catch (error) {
    console.error('Error in list-clips API:', error);
    res.status(500).json({ 
      error: 'Failed to fetch clips',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}

// Helper function to get cached or new temporary link
async function getCachedOrNewLink(dbx: Dropbox, path: string): Promise<string> {
  const cached = linkCache.get(path);
  const now = Date.now();

  if (cached && (now - cached.timestamp) < CACHE_DURATION) {
    return cached.link;
  }

  const response = await dbx.filesGetTemporaryLink({ path });
  const link = response.result.link;
  
  linkCache.set(path, {
    link,
    timestamp: now
  });

  return link;
} 