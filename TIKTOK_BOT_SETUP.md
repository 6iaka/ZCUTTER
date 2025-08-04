# TikTok Bot Setup Guide

This guide will help you set up the TikTok bot to replace the Make.com automation for posting clips directly to TikTok.

## Overview

The TikTok bot uses Puppeteer (headless browser automation) to:
- Log into your TikTok account
- Upload videos from your generated clips
- Add captions and hashtags
- Post content automatically
- Handle scheduled posts

## Prerequisites

1. **TikTok Account**: You need a TikTok account with posting permissions
2. **Node.js**: Version 16 or higher
3. **Chrome/Chromium**: The bot uses Puppeteer which requires Chrome

## Installation

The bot dependencies are already installed:
```bash
npm install puppeteer
```

## Environment Variables

Add these to your `.env` file:

```env
# TikTok Bot Configuration
TIKTOK_USERNAME=your_tiktok_username_or_email
TIKTOK_PASSWORD=your_tiktok_password

# Optional: Set to false for debugging (shows browser window)
NODE_ENV=production
```

## Security Considerations

⚠️ **Important Security Notes:**

1. **Never commit credentials to version control**
2. **Use environment variables for all sensitive data**
3. **Consider using a dedicated TikTok account for automation**
4. **Be aware of TikTok's terms of service regarding automation**

## Setup Steps

### 1. Configure Environment Variables

Edit your `.env` file and add your TikTok credentials:

```env
TIKTOK_USERNAME=your_username
TIKTOK_PASSWORD=your_password
```

### 2. Test the Bot

You can test the bot by running:

```bash
npm run dev
```

Then navigate to the Automation page and try posting a clip.

### 3. First-Time Login

On first run, the bot will:
1. Launch a browser window (if not in production mode)
2. Navigate to TikTok login page
3. Enter your credentials
4. Handle any 2FA if required
5. Save the session for future use

## How It Works

### Authentication
- The bot stores browser sessions to avoid re-login
- Sessions are saved in a temporary directory
- If login fails, check your credentials and TikTok's current login flow

### Video Upload Process
1. **Download**: Fetches video from Dropbox using temporary links
2. **Upload**: Uses TikTok's web interface to upload the video
3. **Caption**: Adds your specified caption and hashtags
4. **Post**: Clicks the post button and waits for confirmation

### Scheduling
- Posts are stored in the database with scheduled times
- A background scheduler checks every minute for posts to publish
- Posts are processed within a 5-minute window of their scheduled time

## API Endpoints

### Post Immediately
```
POST /api/post-to-tiktok
{
  "clipId": "clip_id",
  "title": "Video Title",
  "clipUrl": "/clips/clip_id.mp4",
  "caption": "Your caption",
  "hashtags": ["#viral", "#trending"]
}
```

### Schedule Post
```
POST /api/schedule-tiktok-bot
{
  "clipId": "clip_id",
  "title": "Video Title",
  "clipUrl": "/clips/clip_id.mp4",
  "scheduledTime": "2024-01-15T10:00:00Z",
  "caption": "Your caption",
  "hashtags": ["#viral", "#trending"],
  "userId": "user_id"
}
```

### Get Scheduled Posts
```
GET /api/get-scheduled-posts?userId=user_id
```

## Troubleshooting

### Common Issues

1. **Login Failed**
   - Check your username/password
   - TikTok may have changed their login flow
   - Try running in non-headless mode to see what's happening

2. **Upload Failed**
   - Check video format (MP4 recommended)
   - Ensure video file exists in Dropbox
   - TikTok may have file size limits

3. **Bot Not Responding**
   - Check if Chrome is installed
   - Restart the application
   - Check server logs for errors

### Debug Mode

To run in debug mode (shows browser window):

```env
NODE_ENV=development
```

### Manual Testing

You can test the bot manually by:

1. Going to the Automation page
2. Selecting a clip
3. Clicking "Post Now" instead of "Schedule Posts"

## Monitoring

### Logs
The bot logs all activities:
- Login attempts
- Video uploads
- Post confirmations
- Errors and failures

### Database
Scheduled posts are stored in the `scheduledPost` table with status tracking:
- `scheduled`: Waiting to be posted
- `posted`: Successfully posted
- `failed`: Post failed

## Best Practices

1. **Rate Limiting**: Don't post too frequently to avoid TikTok restrictions
2. **Content Quality**: Ensure your clips meet TikTok's content guidelines
3. **Backup Plan**: Keep the Make.com integration as a backup
4. **Testing**: Test with a few posts before scheduling many

## Limitations

1. **TikTok Changes**: TikTok may update their interface, breaking the bot
2. **Detection**: TikTok may detect and block automated posting
3. **2FA**: The bot doesn't handle 2FA automatically
4. **Captcha**: May encounter captcha challenges

## Maintenance

### Regular Tasks
1. Monitor bot logs for errors
2. Check scheduled posts status
3. Update bot selectors if TikTok changes their interface
4. Rotate credentials if needed

### Updates
The bot may need updates when TikTok changes their:
- Login page structure
- Upload interface
- Post confirmation flow

## Support

If you encounter issues:
1. Check the logs for error messages
2. Try running in debug mode
3. Verify your TikTok credentials
4. Check if TikTok has updated their interface

## Migration from Make.com

To migrate from Make.com to the TikTok bot:

1. **Stop Make.com scenarios** that handle TikTok posting
2. **Update your automation settings** to remove webhook URLs
3. **Test the bot** with a few manual posts
4. **Schedule new posts** using the bot instead of Make.com
5. **Monitor** the transition to ensure everything works

The bot provides the same functionality as Make.com but with direct control and no external dependencies. 