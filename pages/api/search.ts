import { NextApiRequest, NextApiResponse } from 'next';

// Map category names to YouTube video category IDs
const categoryMap: { [key: string]: string } = {
  'music': '10',
  'gaming': '20',
  'news': '25',
  'politics': '25',
  'sports': '17',
  'tech': '28',
  'entertainment': '24'
};

// Duration intervals in seconds
const durationIntervals = {
  'short': { min: 0, max: 300 },      // 0-5 minutes
  'medium': { min: 300, max: 900 },   // 5-15 minutes
  'long': { min: 900, max: 1800 },    // 15-30 minutes
  'very-long': { min: 1800, max: Infinity } // 30+ minutes
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { query, category, duration } = req.query;

  if (!query) {
    return res.status(400).json({ error: 'Search query is required' });
  }

  try {
    // Build search URL with category filter if specified
    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.append('part', 'snippet');
    searchUrl.searchParams.append('q', query as string);
    searchUrl.searchParams.append('type', 'video');
    searchUrl.searchParams.append('maxResults', '50');
    searchUrl.searchParams.append('key', process.env.YOUTUBE_API_KEY!);

    // Add category filter if specified
    if (category && category !== 'all' && categoryMap[category as string]) {
      searchUrl.searchParams.append('videoCategoryId', categoryMap[category as string]);
    }

    // First, search for videos with error handling
    const searchResponse = await fetch(searchUrl.toString());

    if (!searchResponse.ok) {
      const errorData = await searchResponse.json();
      console.error('YouTube API search error:', errorData);
      throw new Error(errorData.error?.message || 'Failed to search videos');
    }

    const searchData = await searchResponse.json();
    
    if (!searchData.items || searchData.items.length === 0) {
      return res.status(200).json({ videos: [] });
    }
    
    // Get video IDs from search results
    const videoIds = searchData.items.map((item: any) => item.id.videoId).join(',');
    
    // Fetch video details including duration with error handling
    const detailsResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${videoIds}&key=${process.env.YOUTUBE_API_KEY}`
    );

    if (!detailsResponse.ok) {
      const errorData = await detailsResponse.json();
      console.error('YouTube API details error:', errorData);
      throw new Error(errorData.error?.message || 'Failed to fetch video details');
    }

    const detailsData = await detailsResponse.json();

    const videos = detailsData.items
      .map((item: any) => {
      try {
      // Convert ISO 8601 duration to seconds
      const duration = item.contentDetails.duration;
      const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
      const hours = (match[1] && parseInt(match[1])) || 0;
      const minutes = (match[2] && parseInt(match[2])) || 0;
      const seconds = (match[3] && parseInt(match[3])) || 0;
      const totalSeconds = hours * 3600 + minutes * 60 + seconds;

        // Get the highest quality thumbnail available
        const thumbnails = item.snippet.thumbnails;
        const thumbnail = thumbnails.maxres?.url || thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url;

      return {
        id: item.id,
        title: item.snippet.title,
          thumbnail: thumbnail,
        channel: item.snippet.channelTitle,
        publishedAt: item.snippet.publishedAt,
        duration: totalSeconds,
          viewCount: parseInt(item.statistics.viewCount) || 0,
            description: item.snippet.description,
            category: category || 'all'
      };
      } catch (error) {
        console.error('Error processing video item:', error);
        return null;
      }
      })
      .filter(Boolean) // Remove any null items from processing errors
      .filter((video: any) => {
        // Apply duration filter if specified
        if (duration && duration !== 'all') {
          const interval = durationIntervals[duration as keyof typeof durationIntervals];
          if (interval) {
            return video.duration >= interval.min && video.duration < interval.max;
          }
        }
        return true;
      });

    res.status(200).json({ videos });
  } catch (error) {
    console.error('Error searching videos:', error);
    res.status(500).json({ 
      error: 'Failed to search videos',
      message: error instanceof Error ? error.message : 'An unexpected error occurred'
    });
  }
} 