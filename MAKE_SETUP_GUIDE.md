# Make.com TikTok Automation Setup Guide

## Overview
This guide will help you set up Make.com (Integromat) to automate TikTok posting from ZCutter clips. This approach is more reliable than browser automation due to TikTok's security measures.

## Prerequisites
- Make.com account (free tier available)
- ZCutter app running and configured with Dropbox
- TikTok Creator Studio access

## Step 1: Create Make.com Scenario

### 1.1 Create New Scenario
1. **Log into Make.com**
2. **Click "Create a new scenario"**
3. **Name it**: "ZCutter TikTok Automation"

### 1.2 Add Webhook Trigger
1. **Add "Set up a webhook" module**
2. **Copy the webhook URL** (you'll need this for ZCutter)
3. **Test the webhook** to make sure it's working

## Step 2: Configure Webhook Data Structure

The webhook will receive this data structure from ZCutter:

```json
{
  "clipId": "1749823846835_2tf7frvx5_1",
  "title": "Amazing Clip Title",
  "clipUrl": "/clips/1749823846835_2tf7frvx5_1.mp4",
  "thumbnail": "https://dl.dropboxusercontent.com/...",
  "scheduledTime": "2024-01-15T10:30:00.000Z",
  "caption": "Amazing clip! 🎬 #viral #fyp",
  "hashtags": ["#viral", "#fyp", "#trending"],
  "status": "scheduled",
  "userId": "default_user"
}
```

## Step 3: Add HTTP Request for Download URL

### 3.1 Add HTTP Module
1. **Add "HTTP" module** after the webhook
2. **Configure as follows**:
   - **Method**: GET
   - **URL**: `https://your-zcutter-domain.com/api/get-clip-download-url?clipId={{1.clipId}}`
   - **Parse response**: Yes

### 3.2 Expected Response
The HTTP request will return:
```json
{
  "success": true,
  "downloadUrl": "https://dl.dropboxusercontent.com/...",
  "clipId": "1749823846835_2tf7frvx5_1"
}
```

## Step 4: Add Buffer Module for Scheduling

### 4.1 Add Buffer Module
1. **Add "Buffer" module** after the HTTP request
2. **Configure as follows**:
   - **Collection**: TikTok Posts
   - **Key**: `{{1.clipId}}`
   - **Value**: 
     ```json
     {
       "clipId": "{{1.clipId}}",
       "title": "{{1.title}}",
       "downloadUrl": "{{2.downloadUrl}}",
       "caption": "{{1.caption}}",
       "hashtags": "{{1.hashtags}}",
       "scheduledTime": "{{1.scheduledTime}}"
     }
     ```

### 4.2 Configure Buffer Settings
1. **Set buffer to run every 5 minutes**
2. **Add filter**: Only process items where `scheduledTime` is in the past
3. **Add limit**: Process max 1 item per execution

## Step 5: Add TikTok Creator Studio Integration

### 5.1 Add TikTok Module
1. **Add "TikTok" module** after Buffer
2. **Connect your TikTok account**
3. **Configure video upload**:
   - **Video file**: Use the download URL from step 2
   - **Caption**: `{{3.caption}}`
   - **Hashtags**: `{{3.hashtags}}`

### 5.2 Alternative: Use HTTP to TikTok API
If TikTok module doesn't work, use HTTP requests:
1. **Add "HTTP" module**
2. **Method**: POST
3. **URL**: `https://www.tiktok.com/api/upload/video/`
4. **Headers**: Include your TikTok session cookies
5. **Body**: Form data with video file and caption

## Step 6: Add Error Handling

### 6.1 Add Router
1. **Add "Router" module** after Buffer
2. **Create two routes**:
   - **Success**: TikTok upload successful
   - **Error**: Any errors occurred

### 6.2 Add Error Notification
1. **Add "Email" or "Slack" module** to error route
2. **Send notification** when upload fails
3. **Include error details** and clip information

## Step 7: Update ZCutter Configuration

### 7.1 Update Automation Settings
1. **Go to ZCutter** → Automation page
2. **Set webhook URL** to your Make.com webhook
3. **Test the connection**

### 7.2 Configure Scheduling
1. **Set default scheduling time** (e.g., 5 minutes from now)
2. **Configure default captions** and hashtags
3. **Test with a sample clip**

## Step 8: Test the Complete Flow

### 8.1 Test Steps
1. **Create a test clip** in ZCutter
2. **Schedule it** for 2 minutes from now
3. **Check Make.com execution history**
4. **Verify TikTok post** appears on your account

### 8.2 Debugging
If something fails:
1. **Check Make.com execution logs**
2. **Verify webhook data** using debug endpoint
3. **Test download URL** manually
4. **Check TikTok account** permissions

## Step 9: Production Setup

### 9.1 Optimize Performance
1. **Set buffer to run every 1 minute** for faster posting
2. **Add rate limiting** to avoid TikTok restrictions
3. **Configure multiple TikTok accounts** if needed

### 9.2 Monitoring
1. **Set up notifications** for failed uploads
2. **Monitor execution history** regularly
3. **Track successful posts** vs failures

## Troubleshooting

### Common Issues

#### Issue 1: Webhook Not Receiving Data
**Solution**: 
- Check webhook URL in ZCutter
- Test webhook from ZCutter Automation page
- Verify Make.com webhook is active

#### Issue 2: Download URL Not Working
**Solution**:
- Check clip exists in Dropbox
- Verify clipId format
- Test download URL manually

#### Issue 3: TikTok Upload Fails
**Solution**:
- Check TikTok account permissions
- Verify video format (MP4, vertical)
- Check file size limits
- Try manual upload first

#### Issue 4: Buffer Not Processing
**Solution**:
- Check scheduledTime format
- Verify buffer is running
- Check filter conditions

## Advanced Configuration

### Multiple TikTok Accounts
1. **Create separate scenarios** for each account
2. **Use different webhook URLs**
3. **Configure account-specific settings**

### Custom Captions and Hashtags
1. **Use Make.com variables** for dynamic content
2. **Add random hashtag selection**
3. **Include trending hashtags**

### Analytics and Reporting
1. **Add Google Sheets** to track posts
2. **Use Make.com analytics** to monitor performance
3. **Set up success/failure notifications**

## Security Considerations

1. **Use HTTPS** for all webhook URLs
2. **Validate webhook data** in Make.com
3. **Secure TikTok credentials** properly
4. **Monitor for suspicious activity**

This setup provides a robust, scalable solution for TikTok automation that's much more reliable than browser automation. 