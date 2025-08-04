import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { getAuthUrl } from '../lib/dropbox';

export default function DropboxAuth() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    // If we have a code in the URL, we're returning from Dropbox
    const { code } = router.query;
    if (code) {
      handleCallback(code as string);
    }
  }, [router.query]);

  const handleCallback = async (code: string) => {
    try {
      const response = await fetch(`/api/dropbox-callback?code=${code}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.details || 'Failed to get tokens');
      }

      setSuccess('Successfully connected to Dropbox! Redirecting...');
      
      // Wait a moment to show the success message
      setTimeout(() => {
        router.push('/');
      }, 2000);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'An unexpected error occurred');
    }
  };

  const handleAuth = () => {
    // Redirect to Dropbox auth page
    window.location.href = getAuthUrl();
  };

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow-lg">
        <div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Dropbox Authentication
          </h2>
          {error && (
            <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-md">
              {error}
            </div>
          )}
          {success && (
            <div className="mt-4 p-4 bg-green-50 text-green-700 rounded-md">
              {success}
            </div>
          )}
        </div>
        <div className="mt-8 space-y-6">
          <button
            onClick={handleAuth}
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Connect to Dropbox
          </button>
        </div>
      </div>
    </div>
  );
} 