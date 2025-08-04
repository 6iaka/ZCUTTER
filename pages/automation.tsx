import React, { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/router';
import Layout from '../components/Layout';

interface Clip {
  id: string;
  title: string;
  thumbnail?: string;
  duration?: number;
  createdAt: string;
}

interface ScheduledPost {
  id: string;
  clipId: string;
  title: string;
  scheduledTime: string;
  status: 'scheduled' | 'posted' | 'failed';
  caption: string;
  hashtags: string[];
}

export default function Automation() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [clips, setClips] = useState<Clip[]>([]);
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPost[]>([]);
  const [selectedClip, setSelectedClip] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [postNow, setPostNow] = useState(false);

  useEffect(() => {
    if (status === 'loading') return;
    if (!session) {
      router.push('/login');
      return;
    }
    loadClips();
    loadScheduledPosts();
    setDefaultScheduledTime(); // Set default time
  }, [session, status]);

  const loadClips = async () => {
    try {
      const response = await fetch('/api/list-clips');
      if (response.ok) {
        const data = await response.json();
        setClips(data.clips || []);
      }
    } catch (error) {
      console.error('Error loading clips:', error);
    }
  };

  const loadScheduledPosts = async () => {
    try {
      const response = await fetch('/api/get-scheduled-posts');
      if (response.ok) {
        const data = await response.json();
        setScheduledPosts(data.posts || []);
      }
    } catch (error) {
      console.error('Error loading scheduled posts:', error);
    }
  };

  const schedulePost = async () => {
    if (!selectedClip || !caption) {
      setMessage('Please fill in all required fields');
      return;
    }

    if (!postNow && !scheduledTime) {
      setMessage('Please select either "Post Now" or set a scheduled time');
      return;
    }

    setIsLoading(true);
    try {
      const clip = clips.find(c => c.id === selectedClip);
      if (!clip) {
        setMessage('Selected clip not found');
        return;
      }

      const hashtagArray = hashtags.split(',').map(tag => tag.trim()).filter(tag => tag);

      const response = await fetch('/api/schedule-tiktok-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clipId: selectedClip,
          title: clip.title,
          clipUrl: `/clips/${selectedClip}.mp4`,
          caption: caption,
          hashtags: hashtagArray,
          scheduledTime: postNow ? undefined : scheduledTime,
          userId: session?.user?.id || 'default_user',
          postNow: postNow
        })
      });

      if (response.ok) {
        const result = await response.json();
        setMessage(result.message || 'Post processed successfully!');
        setSelectedClip('');
        setCaption('');
        setHashtags('');
        setScheduledTime('');
        setPostNow(false);
        loadScheduledPosts();
      } else {
        const error = await response.json();
        setMessage(`Error: ${error.error || 'Failed to process post'}`);
      }
    } catch (error) {
      setMessage('Error processing post');
    } finally {
      setIsLoading(false);
    }
  };

  const cancelScheduledPost = async (postId: string) => {
    try {
      const response = await fetch('/api/cancel-scheduled-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId, userId: session?.user?.id || 'default_user' })
      });

      if (response.ok) {
        setMessage('Post cancelled successfully!');
        loadScheduledPosts();
      } else {
        const error = await response.json();
        setMessage(`Error: ${error.error || 'Failed to cancel post'}`);
      }
    } catch (error) {
      setMessage('Error cancelling post');
    }
  };

  const testWebhook = async () => {
    if (!webhookUrl) {
      setMessage('Please enter a webhook URL');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/debug-webhook-received', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl,
          testData: {
            clipId: 'test_clip_123',
            title: 'Test Clip',
            clipUrl: '/clips/test_clip_123.mp4',
            caption: 'Test caption #viral #fyp',
            hashtags: ['#viral', '#fyp'],
            scheduledTime: new Date().toISOString(),
            status: 'scheduled'
          }
        })
      });

      if (response.ok) {
        setMessage('Test webhook sent successfully! Check your Make.com scenario.');
      } else {
        const error = await response.json();
        setMessage(`Error: ${error.error || 'Failed to send test webhook'}`);
      }
    } catch (error) {
      setMessage('Error sending test webhook');
    } finally {
      setIsLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const setDefaultScheduledTime = () => {
    // Set default time to 5 minutes from now
    const now = new Date();
    const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000);
    const isoString = fiveMinutesFromNow.toISOString().slice(0, 16); // Format for datetime-local input
    setScheduledTime(isoString);
  };

  const handlePostNowChange = (checked: boolean) => {
    setPostNow(checked);
    if (checked) {
      setScheduledTime(''); // Clear scheduled time when posting now
    } else {
      setDefaultScheduledTime(); // Set default time when switching to schedule
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'posted': return 'text-green-600';
      case 'failed': return 'text-red-600';
      case 'scheduled': return 'text-blue-600';
      default: return 'text-gray-600';
    }
  };

  if (status === 'loading') {
    return <div className="flex justify-center items-center min-h-screen">Loading...</div>;
  }

  if (!session) {
    return null;
  }

  return (
    <Layout>
      <div className="max-w-6xl mx-auto p-6">
        <h1 className="text-3xl font-bold mb-8">TikTok Automation</h1>
        
        {message && (
          <div className={`p-4 mb-6 rounded-lg ${
            message.includes('Error') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
          }`}>
            {message}
          </div>
        )}

        {/* Make.com Configuration */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4">Make.com Configuration</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Webhook URL
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hook.eu1.make.com/your-webhook-url"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <button
              onClick={testWebhook}
              disabled={isLoading}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {isLoading ? 'Testing...' : 'Test Webhook'}
            </button>
          </div>
        </div>

        {/* Schedule New Post */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4">Schedule New Post</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select Clip
              </label>
              <select
                value={selectedClip}
                onChange={(e) => setSelectedClip(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Choose a clip...</option>
                {clips.map((clip) => (
                  <option key={clip.id} value={clip.id}>
                    {clip.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Scheduled Time
              </label>
              <input
                type="datetime-local"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                disabled={postNow}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50"
              />
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={postNow}
                  onChange={(e) => handlePostNowChange(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm font-medium text-gray-700">Post Now (immediate)</span>
              </label>
              {postNow && (
                <p className="text-sm text-gray-500 mt-1">
                  The post will be sent for immediate processing
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Caption
              </label>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write your caption here... #viral #fyp"
                rows={3}
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Hashtags (comma-separated)
              </label>
              <input
                type="text"
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                placeholder="#viral, #fyp, #trending"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div className="md:col-span-2">
              <button
                onClick={schedulePost}
                disabled={isLoading || !selectedClip || !caption}
                className="w-full bg-green-600 text-white py-3 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Processing...' : (postNow ? 'Post Now' : 'Schedule Post')}
              </button>
            </div>
          </div>
        </div>

        {/* Scheduled Posts */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Scheduled Posts</h2>
          {scheduledPosts.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No scheduled posts</p>
          ) : (
            <div className="space-y-4">
              {scheduledPosts.map((post) => (
                <div key={post.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h3 className="font-semibold">{post.title}</h3>
                      <p className="text-sm text-gray-600 mt-1">{post.caption}</p>
                      <p className="text-sm text-gray-500 mt-1">
                        Scheduled: {formatDate(post.scheduledTime)}
                      </p>
                      <p className={`text-sm font-medium mt-1 ${getStatusColor(post.status)}`}>
                        Status: {post.status}
                      </p>
                    </div>
                    {post.status === 'scheduled' && (
                      <button
                        onClick={() => cancelScheduledPost(post.id)}
                        className="bg-red-600 text-white px-3 py-1 rounded text-sm hover:bg-red-700"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
} 