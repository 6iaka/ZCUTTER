import { NextApiRequest, NextApiResponse } from 'next';
import { getDropboxClient } from '../../lib/dropbox';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  console.log('Delete video API called with method:', req.method);
  console.log('Request query:', req.query);
  console.log('Request headers:', req.headers);

  if (req.method !== 'DELETE') {
    console.log('Method not allowed:', req.method);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { videoId } = req.query;
  console.log('Video ID from query:', videoId);
  console.log('Video ID type:', typeof videoId);
  console.log('Video ID length:', videoId?.length);

  if (!videoId || typeof videoId !== 'string') {
    console.log('Invalid video ID:', videoId);
    return res.status(400).json({ error: 'Video ID is required' });
  }

  try {
    console.log('Initializing Dropbox client...');
    const dbx = await getDropboxClient();

    console.log(`Starting deletion process for video ID ${videoId}`);

    // First, we need to find the actual files in Dropbox that match this video ID
    console.log('Searching for files related to video ID:', videoId);
    
    // List all files in the videos directory to find the ones related to this video ID
    const videosList = await dbx.filesListFolder({
      path: '/videos',
      recursive: false
    });

    console.log('All files in /videos:', videosList.result.entries.map(e => e.name));

    // Find files related to this video ID
    const relatedFiles = videosList.result.entries.filter(entry => {
      // Check if the file name contains the video ID or if it's a metadata file for this video
      const isRelated = entry.name.includes(videoId) || 
        (entry.name.endsWith('.json') && entry.name.includes(videoId)) ||
        (entry.name.endsWith('.mp4') && entry.name.includes(videoId)) ||
        (entry.name.endsWith('.jpg') && entry.name.includes(videoId));
      
      if (isRelated) {
        console.log(`Found related file: ${entry.name} (path: ${entry.path_display})`);
      }
      return isRelated;
    });

    // If no files found by direct name matching, try to find by checking metadata
    if (relatedFiles.length === 0) {
      console.log('No direct matches found, checking metadata files...');
      
      // Look for metadata files that might contain this video ID
      const metadataFiles = videosList.result.entries.filter(entry => 
        entry.name.endsWith('.json')
      );
      
      console.log('Found metadata files:', metadataFiles.map(f => f.name));
      
      // Check each metadata file to see if it contains the video ID
      for (const metadataFile of metadataFiles) {
        try {
          console.log(`Checking metadata file: ${metadataFile.name}`);
          const metadataResponse = await dbx.filesDownload({
            path: metadataFile.path_display!,
          });
          
          const metadata = JSON.parse(
            Buffer.from((metadataResponse.result as any).fileBinary).toString()
          );
          
          console.log(`Metadata content for ${metadataFile.name}:`, metadata);
          
          // Check if this metadata file is for the video we want to delete
          if (metadata.videoId === videoId || metadata.id === videoId) {
            console.log(`Found matching metadata file: ${metadataFile.name}`);
            
            // Get the base name from the metadata file
            const baseName = metadataFile.name.replace('.json', '');
            console.log(`Base name: ${baseName}`);
            
            // Find all files with this base name
            const filesWithBaseName = videosList.result.entries.filter(entry => 
              entry.name.startsWith(baseName) || entry.name.includes(baseName)
            );
            
            console.log(`Found files with base name ${baseName}:`, filesWithBaseName.map(f => f.name));
            
            if (filesWithBaseName.length > 0) {
              console.log('Adding files to deletion list');
              relatedFiles.push(...filesWithBaseName);
            }
            
            break; // Found the matching metadata, no need to check others
          }
        } catch (error) {
          console.log(`Error reading metadata file ${metadataFile.name}:`, error);
          continue;
        }
      }
    }

    console.log(`Found ${relatedFiles.length} related files to delete`);
    console.log('Related files:', relatedFiles.map(f => f.name));

    if (relatedFiles.length === 0) {
      console.log('No files found for this video ID');
      return res.status(404).json({ error: 'No files found for this video ID' });
    }

    // Delete all associated files
    console.log('Starting deletion of main files...');
    const deletePromises = relatedFiles.map(async (fileEntry) => {
      try {
        console.log(`Attempting to delete file: ${fileEntry.path_display}`);
        await dbx.filesDeleteV2({ path: fileEntry.path_display! });
        console.log(`Successfully deleted ${fileEntry.path_display}`);
      } catch (error: any) {
        console.log(`Error details for ${fileEntry.path_display}:`, {
          status: error.status,
          message: error.message,
          error: error
        });
        // If file doesn't exist, that's okay
        if (error.status === 409) {
          console.log(`File ${fileEntry.path_display} not found, skipping deletion`);
        } else {
          console.error(`Error deleting ${fileEntry.path_display}:`, error);
          throw error;
        }
      }
    });

    // Wait for all deletions to complete
    console.log('Waiting for main file deletions to complete...');
    await Promise.all(deletePromises);
    console.log('All video files deleted successfully');

    console.log('Deletion process completed successfully');
    res.status(200).json({ 
      message: 'Video and all associated files deleted successfully',
      deletedFiles: relatedFiles.length
    });
  } catch (error) {
    console.error('Error in main deletion process:', error);
    console.error('Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    res.status(500).json({ 
      error: error instanceof Error ? error.message : 'Failed to delete video',
      details: error instanceof Error ? error.stack : undefined
    });
  }
} 