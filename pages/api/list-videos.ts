import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const dbx = await getDropboxClient();
    console.log('Listing files in /videos directory...');
    
    // List all files in the videos directory
    const response = await dbx.filesListFolder({
      path: '/videos',
      include_media_info: true,
    });

    console.log('Found files:', response.result.entries.map(e => e.name));

    // Filter for video files and get their metadata
    const videoFiles = response.result.entries.filter(entry => 
      entry.name.endsWith('.mp4')
    );

    console.log('Video files found:', videoFiles.map(f => f.name));

    if (videoFiles.length === 0) {
      return res.status(200).json({ videos: [] });
    }

    const videos = await Promise.all(
      videoFiles.map(async (videoFile) => {
        const baseName = videoFile.name.replace('.mp4', '');
        console.log('Processing video file:', {
          name: videoFile.name,
          baseName: baseName,
          path: videoFile.path_display
        });
        
        try {
          // Get metadata file
          const metadataPath = `/videos/${baseName}.json`;
          console.log('Looking for metadata at:', metadataPath);
          
          const metadataResponse = await dbx.filesDownload({
            path: metadataPath,
          });

          const metadata = JSON.parse(
            Buffer.from((metadataResponse.result as any).fileBinary).toString()
          );
          console.log('Metadata for', baseName, ':', metadata);

          // Only include non-generated videos (garage videos)
          if (metadata.isGenerated) {
            console.log('Skipping generated video:', baseName);
            return null;
          }

          // Get temporary link for the video
          const tempLinkResponse = await dbx.filesGetTemporaryLink({
            path: `/videos/${videoFile.name}`,
          });

          // Get thumbnail if it exists
          let thumbnail = metadata.thumbnail;
          if (!thumbnail) {
            try {
              const thumbResponse = await dbx.filesGetTemporaryLink({
                path: `/videos/${baseName}_thumb.jpg`,
              });
              thumbnail = thumbResponse.result.link;
            } catch (error) {
              console.log(`No thumbnail found for ${baseName}`);
            }
          }

          const video = {
            id: metadata.videoId || baseName,
            title: metadata.title || 'Untitled Video',
            clipUrl: tempLinkResponse.result.link,
            status: 'completed',
            thumbnail: thumbnail,
            duration: metadata.duration || 0,
            createdAt: metadata.downloadedAt || metadata.createdAt || new Date().toISOString(),
            channel: metadata.channel || 'Unknown Channel',
            viewCount: metadata.viewCount || '0',
            publishedAt: metadata.publishedAt || metadata.downloadedAt || metadata.createdAt,
            isGenerated: false
          };
          console.log('Created video object:', video);
          return video;
        } catch (error) {
          console.error(`Error processing video ${videoFile.name}:`, error);
          return null;
        }
      })
    );

    // Filter out any null entries (failed video processing or generated videos)
    const validVideos = videos.filter(video => video !== null);
    console.log('Final videos list:', validVideos);

    return res.status(200).json({ videos: validVideos });
  } catch (error) {
    console.error('Error in list-videos endpoint:', error);
    return res.status(500).json({ 
      error: 'Failed to list videos',
      details: error instanceof Error ? error.message : 'Unknown error occurred while fetching videos'
    });
  }
} 