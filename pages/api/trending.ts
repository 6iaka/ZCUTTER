import { NextApiRequest, NextApiResponse } from 'next';

const YOUTUBE_API_BASE_URL = 'https://www.googleapis.com/youtube/v3';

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

async function fetchVideos(url: URL, apiKey: string) {
  const response = await fetch(url.toString());
  if (!response.ok) {
    const errorText = await response.text();
    console.error('YouTube API error:', errorText);
    throw new Error(errorText);
  }
  return response.json();
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  const regionCode = process.env.REGION_CODE || 'US';
  const maxResults = '50';
  const category = req.query.category as string || 'all';
  const duration = req.query.duration as string || 'all';
  const pageToken = req.query.pageToken as string;

  if (!apiKey) {
    return res.status(500).json({ error: 'YouTube API key is required' });
  }

  try {
    let allVideos: any[] = [];
    let nextPageToken: string | undefined;

    // First, try to get trending videos
    const trendingUrl = new URL(`${YOUTUBE_API_BASE_URL}/videos`);
    trendingUrl.searchParams.append('part', 'snippet,contentDetails,statistics');
    trendingUrl.searchParams.append('chart', 'mostPopular');
    trendingUrl.searchParams.append('regionCode', regionCode);
    trendingUrl.searchParams.append('maxResults', maxResults);
    trendingUrl.searchParams.append('key', apiKey);

    if (category !== 'all' && categoryMap[category]) {
      trendingUrl.searchParams.append('videoCategoryId', categoryMap[category]);
    }

    if (pageToken) {
      trendingUrl.searchParams.append('pageToken', pageToken);
    }

    try {
      const trendingData = await fetchVideos(trendingUrl, apiKey);
      allVideos = [...trendingData.items];
      nextPageToken = trendingData.nextPageToken;
    } catch (error) {
      console.error('Error fetching trending videos:', error);
    }

    // If we don't have enough videos, fetch popular videos in the category
    if (allVideos.length < 20) {
      const popularUrl = new URL(`${YOUTUBE_API_BASE_URL}/search`);
      popularUrl.searchParams.append('part', 'snippet');
      popularUrl.searchParams.append('type', 'video');
      popularUrl.searchParams.append('order', 'viewCount');
      popularUrl.searchParams.append('regionCode', regionCode);
      popularUrl.searchParams.append('maxResults', maxResults);
      popularUrl.searchParams.append('key', apiKey);

      if (category !== 'all' && categoryMap[category]) {
        popularUrl.searchParams.append('videoCategoryId', categoryMap[category]);
      }

      if (pageToken) {
        popularUrl.searchParams.append('pageToken', pageToken);
      }

      try {
        const popularData = await fetchVideos(popularUrl, apiKey);
        const videoIds = popularData.items.map((item: any) => item.id.videoId).join(',');
        
        if (videoIds) {
        // Get full video details
        const detailsUrl = new URL(`${YOUTUBE_API_BASE_URL}/videos`);
        detailsUrl.searchParams.append('part', 'snippet,contentDetails,statistics');
        detailsUrl.searchParams.append('id', videoIds);
        detailsUrl.searchParams.append('key', apiKey);

        const detailsData = await fetchVideos(detailsUrl, apiKey);
        allVideos = [...allVideos, ...detailsData.items];
        }
        nextPageToken = popularData.nextPageToken;
      } catch (error) {
        console.error('Error fetching popular videos:', error);
      }
    }

    // Map and filter the videos
    const videos = allVideos
      .map((item: any) => {
        const duration = item.contentDetails.duration;
        const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
        const hours = (match[1] && parseInt(match[1])) || 0;
        const minutes = (match[2] && parseInt(match[2])) || 0;
        const seconds = (match[3] && parseInt(match[3])) || 0;
        const totalSeconds = hours * 3600 + minutes * 60 + seconds;

        return {
          id: item.id,
          title: item.snippet.title,
          thumbnail: item.snippet.thumbnails.high.url,
          channel: item.snippet.channelTitle,
          viewCount: item.statistics.viewCount,
          publishedAt: item.snippet.publishedAt,
          duration: totalSeconds,
          category: category
        };
      })
      .filter((video: any) => {
        if (duration === 'all') return true;
        const interval = durationIntervals[duration as keyof typeof durationIntervals];
        if (!interval) return true;
        return video.duration >= interval.min && video.duration < interval.max;
      });

    // Remove duplicates
    const uniqueVideos = videos.filter((video, index, self) =>
      index === self.findIndex((v) => v.id === video.id)
    );

    return res.status(200).json({ 
      videos: uniqueVideos,
      nextPageToken,
      hasMore: !!nextPageToken
    });
  } catch (error) {
    console.error('Error in trending API:', error);
    return res.status(500).json({ 
      error: error instanceof Error ? error.message : 'An unexpected error occurred' 
    });
  }
} 