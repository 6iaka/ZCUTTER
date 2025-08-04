import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const dbx = await getDropboxClient();
    // List all files in the videos directory
    const response = await dbx.filesListFolder({
      path: '/videos',
      include_media_info: true,
    });

    // Filter for video files and get their metadata
    const videoFiles = response.result.entries.filter(entry => 
      entry.name.endsWith('.mp4')
    );

    if (videoFiles.length === 0) {
      return res.status(200).json({ videos: [] });
    }

    const videos = await Promise.all(
      videoFiles.map(async (videoFile) => {
        const baseName = videoFile.name.replace('.mp4', '');
        
        try {
          // Get metadata file
          const metadataResponse = await dbx.filesDownload({
            path: `/videos/${baseName}.json`,
          });

          const metadata = JSON.parse(
            Buffer.from((metadataResponse.result as any).fileBinary).toString()
          );

          // Only include generated clips
          if (!metadata.isGenerated) {
            return null;
          }

          // Get temporary link for the video
          const tempLinkResponse = await dbx.filesGetTemporaryLink({
            path: `/videos/${videoFile.name}`,
          });

          return {
            id: metadata.videoId || metadata.id,
            title: metadata.title || 'Untitled Video',
            clipUrl: tempLinkResponse.result.link,
            status: 'completed',
            thumbnail: metadata.thumbnail,
            duration: metadata.duration || 0,
            createdAt: metadata.downloadedAt || metadata.createdAt || new Date().toISOString(),
            channel: metadata.channel || 'Unknown Channel',
            viewCount: metadata.viewCount || '0',
            publishedAt: metadata.publishedAt || metadata.downloadedAt || metadata.createdAt,
            isGenerated: true,
            caption: metadata.caption || '',
            timestamp: metadata.timestamp || 0
          };
        } catch (error) {
          console.error(`Error processing video ${videoFile.name}:`, error);
          return null;
        }
      })
    );

    // Filter out any null entries (failed video processing or non-generated videos)
    const validVideos = videos.filter(video => video !== null);

    return res.status(200).json({ videos: validVideos });
  } catch (error) {
    console.error('Error in videos endpoint:', error);
    return res.status(500).json({ 
      error: 'Failed to fetch videos',
      details: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
} 