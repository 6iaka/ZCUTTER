import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import { Clip } from '@prisma/client';
import { getDropboxClient } from '../lib/dropbox';

// Lazy load the video player modal
const VideoPlayerModal = dynamic(() => import('../components/VideoPlayerModal'), {
  ssr: false
});

// Add this constant at the top of the file, after the imports
const PLACEHOLDER_THUMBNAIL = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjU2OCIgdmlld0JveD0iMCAwIDMyMCA1NjgiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHJlY3Qgd2lkdGg9IjMyMCIgaGVpZ2h0PSI1NjgiIGZpbGw9IiNFNUU3RUIiLz48cGF0aCBkPSJNMTYwIDI4NGM0NC4xODMgMCA4MC0zNS44MTcgODAtODBTMjA0LjE4MyAxMjQgMTYwIDEyNHMtODAgMzUuODE3LTgwIDgwIDM1LjgxNyA4MCA4MCA4MHptMCAxNjBjLTQ0LjE4MyAwLTgwIDM1LjgxNy04MCA4MHMzNS44MTcgODAgODAgODAgODAtMzUuODE3IDgwLTgwLTM1LjgxNy04MC04MC04MHoiIGZpbGw9IiNEMUQ1REIiLz48L3N2Zz4=';

interface Video {
  id: string;
  title: string;
  clipUrl: string;
  status: string;
  thumbnail?: string;
  duration?: number;
  createdAt?: string;
  channel?: string;
  viewCount?: string;
  publishedAt?: string;
  isGenerated: boolean;
}

const formatDuration = (seconds: number = 0) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

export default function Garage() {
  const router = useRouter();
  const [videos, setVideos] = useState<Video[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedVideos, setSelectedVideos] = useState<Set<string>>(new Set());
  const [downloadingVideo, setDownloadingVideo] = useState<string | null>(null);
  const [deletingVideo, setDeletingVideo] = useState<string | null>(null);
  const [generatingVideo, setGeneratingVideo] = useState<string | null>(null);
  const [generationProgress, setGenerationProgress] = useState<string>('');
  const [generationStep, setGenerationStep] = useState<number>(0);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [videoToDelete, setVideoToDelete] = useState<string | null>(null);
  const [showBulkDeleteConfirmModal, setShowBulkDeleteConfirmModal] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const fetchVideos = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await fetch('/api/list-videos');
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || data.details || 'Failed to fetch videos');
      }
      
      setVideos(data.videos);
    } catch (err) {
      console.error('Error fetching videos:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch videos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  const handleEdit = (videoId: string) => {
    router.push(`/editor/${videoId}`);
  };

  const handleVideoClick = (video: Video) => {
    if (isSelectMode) return;
    setSelectedVideo(video);
  };

  const handleCloseModal = () => {
    setSelectedVideo(null);
  };

  const handleSelectVideo = (videoId: string) => {
    setSelectedVideos(prev => {
      const newSet = new Set(prev);
      if (newSet.has(videoId)) {
        newSet.delete(videoId);
      } else {
        newSet.add(videoId);
      }
      return newSet;
    });
  };

  const handleDownload = async (video: Video) => {
    try {
      setDownloadingVideo(video.id);
      const response = await fetch(`/api/download-video?videoId=${encodeURIComponent(video.id)}`, {
        method: 'GET',
      });
      
      if (!response.ok) {
        throw new Error('Failed to download video');
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${video.title}.mp4`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error('Error downloading video:', err);
      setError(err instanceof Error ? err.message : 'Failed to download video');
    } finally {
      setDownloadingVideo(null);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    setVideoToDelete(videoId);
    setShowDeleteConfirmModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!videoToDelete) return;
    
    try {
      setDeletingVideo(videoToDelete);
      console.log('Deleting video:', videoToDelete);
      
      const response = await fetch(`/api/delete-video?videoId=${encodeURIComponent(videoToDelete)}`, {
        method: 'DELETE',
      });
      
      console.log('Delete response status:', response.status);
      const responseData = await response.json();
      console.log('Delete response data:', responseData);
      
      if (!response.ok) {
        throw new Error(responseData.error || 'Failed to delete video');
      }
      
      console.log('Video deleted successfully, updating UI...');
      setVideos(prev => prev.filter(v => v.id !== videoToDelete));
    } catch (err) {
      console.error('Error deleting video:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete video');
    } finally {
      setDeletingVideo(null);
      setShowDeleteConfirmModal(false);
      setVideoToDelete(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedVideos.size === 0) return;

    try {
      setIsBulkDeleting(true);
      setError(null);
      console.log('Starting bulk delete for videos:', Array.from(selectedVideos));

      // Delete each selected video
      const deletePromises = Array.from(selectedVideos).map(async (videoId) => {
        console.log('Deleting video in bulk:', videoId);
        const response = await fetch(`/api/delete-video?videoId=${encodeURIComponent(videoId)}`, {
          method: 'DELETE',
        });

        console.log(`Delete response for ${videoId}:`, response.status);
        const responseData = await response.json();
        console.log(`Delete response data for ${videoId}:`, responseData);

        if (!response.ok) {
          throw new Error(`Failed to delete video ${videoId}: ${responseData.error || 'Unknown error'}`);
        }

        return videoId;
      });

      await Promise.all(deletePromises);
      console.log('All videos deleted successfully, updating UI...');

      // Remove deleted videos from the list
      setVideos(prevVideos => prevVideos.filter(v => !selectedVideos.has(v.id)));
      
      // Clear selection and exit select mode
      setSelectedVideos(new Set());
      setIsSelectMode(false);
    } catch (err) {
      console.error('Error in bulk delete:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete some videos');
    } finally {
      setIsBulkDeleting(false);
      setShowBulkDeleteConfirmModal(false);
    }
  };

  const handleGenerate = async (video: Video) => {
    try {
      setGeneratingVideo(video.id);
      setError(null);
      console.log('Starting generation for video:', {
        id: video.id,
        title: video.title,
        fullVideo: video
      });

      // Step 1: Generate clips
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          videoId: video.id,
          title: video.title 
        }),
      });

      console.log('API response status:', response.status);
      const data = await response.json();
      console.log('API response data:', data);

      if (!response.ok) {
        console.error('Error response:', data);
        throw new Error(data.error || data.details || 'Failed to generate clips');
      }

      // Refresh the videos list
      fetchVideos();
    } catch (error) {
      console.error('Error in handleGenerate:', error);
      setError(error instanceof Error ? error.message : 'An unexpected error occurred');
    } finally {
      setGeneratingVideo(null);
    }
  };

  if (loading) {
    return <div className="flex justify-center items-center min-h-screen">Loading...</div>;
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen">
        <div className="text-red-500 mb-4">{error}</div>
        <button 
          onClick={fetchVideos}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Video Garage</h1>
        <div className="flex space-x-4">
          {isSelectMode ? (
            <>
              <button
                onClick={() => {
                  setSelectedVideos(new Set());
                  setIsSelectMode(false);
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowBulkDeleteConfirmModal(true);
                }}
                className="px-4 py-2 text-sm font-medium text-white rounded-md bg-red-600 hover:bg-red-700"
              >
                Delete Selected ({selectedVideos.size})
              </button>
            </>
          ) : (
        <button
              onClick={() => setIsSelectMode(true)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
              Select Videos
        </button>
          )}
        </div>
      </div>

      {videos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16">
          <div className="text-center">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">No videos found</h3>
            <p className="mt-1 text-sm text-gray-500">Download some videos from the home page to get started!</p>
            <div className="mt-6">
              <button
                onClick={() => router.push('/')}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Add New Video
              </button>
            </div>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {videos.map((video) => (
          <div
            key={video.id}
              className={`relative bg-white rounded-lg shadow-sm overflow-hidden ${
              isSelectMode ? 'cursor-pointer' : ''
            } ${selectedVideos.has(video.id) ? 'ring-2 ring-blue-500' : ''}`}
            onClick={() => isSelectMode ? handleSelectVideo(video.id) : handleVideoClick(video)}
          >
            <div className="relative aspect-video group">
              {video.thumbnail ? (
                <img
                  src={video.thumbnail}
                  alt={video.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <video
                  src={video.clipUrl}
                  className="w-full h-full object-cover"
                  controls={false}
                    preload="metadata"
                />
              )}
              <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-opacity duration-200 flex items-center justify-center">
                <div className="transform scale-0 group-hover:scale-100 transition-transform duration-200">
                    <svg className="w-16 h-16 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                </div>
                <div className="absolute bottom-2 right-2 bg-black bg-opacity-75 text-white px-2 py-1 rounded text-sm">
                  {video.duration ? formatDuration(video.duration) : 'Unknown'}
                </div>
              </div>
              <div className="p-4">
                <h3 className="text-lg font-semibold text-gray-900 mb-2 line-clamp-2">{video.title}</h3>
                <div className="text-sm text-gray-500 mb-4">
                  {video.createdAt ? new Date(video.createdAt).toLocaleDateString() : 'Unknown date'}
                </div>
                <div className="flex justify-between items-center">
                  <div className="flex space-x-2">
                  <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleGenerate(video);
                      }}
                      className="p-2 text-gray-500 hover:text-gray-700 focus:outline-none"
                      disabled={generatingVideo === video.id}
                    title="Generate Clips"
                  >
                    {generatingVideo === video.id ? (
                        <svg className="animate-spin w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                      </svg>
                    )}
                    </button>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteVideo(video.id);
                    }}
                    className="p-2 text-red-500 hover:text-red-700 focus:outline-none"
                    disabled={deletingVideo === video.id}
                    title="Delete Video"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}

      {selectedVideo && (
        <VideoPlayerModal
          video={selectedVideo}
          onClose={handleCloseModal}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg overflow-hidden">
            <div className="p-6">
              <div className="flex flex-col items-center">
                <div className="p-4 bg-red-50 rounded-full mb-4">
                  <svg className="w-12 h-12 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Delete Video</h3>
                <p className="text-gray-600 text-center mb-6">
                  Are you sure you want to delete this video? This action cannot be undone.
                </p>
                <div className="flex space-x-4 w-full">
                  <button
                    onClick={() => {
                      setShowDeleteConfirmModal(false);
                      setVideoToDelete(null);
                    }}
                    className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors duration-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteConfirm}
                    disabled={deletingVideo === videoToDelete}
                    className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center space-x-2"
                  >
                    {deletingVideo === videoToDelete ? (
                      <>
                        <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>Deleting...</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        <span>Delete</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
                  </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteConfirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg overflow-hidden">
            <div className="p-6">
              <div className="flex flex-col items-center">
                <div className="p-4 bg-red-50 rounded-full mb-4">
                  <svg className="w-12 h-12 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Delete Multiple Videos</h3>
                <p className="text-gray-600 text-center mb-6">
                  Are you sure you want to delete {selectedVideos.size} selected video{selectedVideos.size !== 1 ? 's' : ''}? This action cannot be undone.
                </p>
                <div className="flex space-x-4 w-full">
                  <button
                    onClick={() => {
                      setShowBulkDeleteConfirmModal(false);
                    }}
                    className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors duration-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleBulkDelete}
                    disabled={isBulkDeleting}
                    className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center space-x-2"
                  >
                    {isBulkDeleting ? (
                      <>
                        <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>Deleting...</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        <span>Delete {selectedVideos.size} Video{selectedVideos.size !== 1 ? 's' : ''}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
} 