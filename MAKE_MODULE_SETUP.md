# Make.com Module Setup Guide - Step by Step

## Overview
This guide will walk you through setting up each module in Make.com for TikTok automation with ZCutter.

## Prerequisites
- Make.com account (free tier works)
- ZCutter app running
- TikTok Creator Studio access
- Dropbox account

---

## Step 1: Create New Scenario

### 1.1 Create Scenario
1. **Log into Make.com**
2. **Click "Create a new scenario"**
3. **Name it**: `ZCutter TikTok Automation`
4. **Click "Create"**

### 1.2 Set Up Webhook Trigger
1. **Click the first module** (the trigger)
2. **Search for "Webhook"**
3. **Select "Webhooks" → "Custom webhook"**
4. **Click "Add"**
5. **Copy the webhook URL** (looks like: `https://hook.eu1.make.com/abc123def456`)
6. **Save this URL** - you'll need it for ZCutter

**📝 Note**: This webhook will receive data from ZCutter when you schedule a post.

---

## Step 2: Add HTTP Request Module (Download URL)

### 2.1 Add HTTP Module
1. **Click the "+" button** after the webhook
2. **Search for "HTTP"**
3. **Select "HTTP" → "Make an HTTP request"**

### 2.2 Configure HTTP Request
1. **Method**: `GET`
2. **URL**: `https://your-zcutter-domain.com/api/get-clip-download-url?clipId={{1.clipId}}`
   - Replace `your-zcutter-domain.com` with your actual domain
   - `{{1.clipId}}` refers to the clipId from the webhook data

### 2.3 Test the Module
1. **Click "Run once"** to test
2. **Check the response** - should return:
   ```json
   {
     "success": true,
     "downloadUrl": "https://dl.dropboxusercontent.com/...",
     "clipId": "your-clip-id"
   }
   ```

---

## Step 3: Add Buffer Module (Scheduling)

### 3.1 Add Buffer Module
1. **Click the "+" button** after the HTTP module
2. **Search for "Buffer"**
3. **Select "Buffer" → "Add an item to a collection"**

### 3.2 Configure Buffer
1. **Collection**: `TikTok Posts` (create new)
2. **Key**: `{{1.clipId}}`
3. **Value**: 
   ```json
   {
     "clipId": "{{1.clipId}}",
     "title": "{{1.title}}",
     "downloadUrl": "{{2.downloadUrl}}",
     "caption": "{{1.caption}}",
     "hashtags": "{{1.hashtags}}",
     "scheduledTime": "{{1.scheduledTime}}",
     "status": "pending"
   }
   ```

### 3.3 Set Buffer Settings
1. **Click "Settings"** (gear icon)
2. **Set "Run every"**: `5 minutes`
3. **Add Filter**:
   - **Condition**: `scheduledTime` is less than or equal to current time
4. **Set "Limit"**: `1` (process one post at a time)

---

## Step 4: Add Router Module (Success/Error Handling)

### 4.1 Add Router
1. **Click the "+" button** after Buffer
2. **Search for "Router"**
3. **Select "Router" → "Router"**

### 4.2 Configure Routes
1. **Route 1**: `Success` (TikTok upload successful)
2. **Route 2**: `Error` (Any errors occurred)

---

## Step 5: Add TikTok Module (Success Route)

### 5.1 Add TikTok Module
1. **Click the "+" button** on the "Success" route
2. **Search for "TikTok"**
3. **Select "TikTok" → "Upload a video"**

### 5.2 Connect TikTok Account
1. **Click "Add"** next to TikTok connection
2. **Follow the OAuth flow**
3. **Authorize Make.com** to access your TikTok account

### 5.3 Configure TikTok Upload
1. **Video file**: `{{3.downloadUrl}}` (from Buffer)
2. **Caption**: `{{3.caption}}`
3. **Hashtags**: `{{3.hashtags}}`
4. **Privacy**: `Public` (or your preference)

---

## Step 6: Add Success Notification (Optional)

### 6.1 Add Email/Slack Module
1. **Click the "+" button** after TikTok module
2. **Search for "Email"** or "Slack"
3. **Configure notification**:
   - **Subject**: `TikTok Post Successful`
   - **Body**: `Post "${3.title}" has been uploaded to TikTok successfully!`

---

## Step 7: Add Error Handling (Error Route)

### 7.1 Add Error Notification
1. **Click the "+" button** on the "Error" route
2. **Search for "Email"** or "Slack"
3. **Configure error notification**:
   - **Subject**: `TikTok Post Failed`
   - **Body**: `Failed to post "${3.title}" to TikTok. Error: {{error}}`

---

## Step 8: Configure ZCutter Webhook

### 8.1 Update Environment Variables
Add to your `.env.local`:
```env
MAKE_WEBHOOK_URL="https://hook.eu1.make.com/your-webhook-url"
```

### 8.2 Test Webhook Connection
1. **Go to ZCutter** → Automation page
2. **Enter your webhook URL**
3. **Click "Test Webhook"**
4. **Check Make.com** - you should see the test data

---

## Step 9: Test Complete Flow

### 9.1 Test Steps
1. **Activate your Make.com scenario**
2. **Schedule a clip** in ZCutter
3. **Check Make.com execution history**
4. **Verify TikTok post** appears on your account

### 9.2 Debugging
If something fails:
1. **Check Make.com execution logs**
2. **Verify webhook data** using debug endpoint
3. **Test download URL** manually
4. **Check TikTok account** permissions

---

## Module Configuration Details

### Webhook Data Structure
Your webhook will receive:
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

### HTTP Response Structure
The download URL request returns:
```json
{
  "success": true,
  "downloadUrl": "https://dl.dropboxusercontent.com/...",
  "clipId": "1749823846835_2tf7frvx5_1"
}
```

### Buffer Data Structure
Buffer stores:
```json
{
  "clipId": "1749823846835_2tf7frvx5_1",
  "title": "Amazing Clip Title",
  "downloadUrl": "https://dl.dropboxusercontent.com/...",
  "caption": "Amazing clip! 🎬 #viral #fyp",
  "hashtags": ["#viral", "#fyp", "#trending"],
  "scheduledTime": "2024-01-15T10:30:00.000Z",
  "status": "pending"
}
```

---

## Troubleshooting

### Common Issues

#### Issue 1: Webhook Not Receiving Data
**Solution**:
- Check webhook URL in ZCutter
- Test webhook from ZCutter Automation page
- Verify Make.com scenario is active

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

---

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

---

## Security Considerations

1. **Use HTTPS** for all webhook URLs
2. **Validate webhook data** in Make.com
3. **Secure TikTok credentials** properly
4. **Monitor for suspicious activity**

This setup provides a robust, scalable solution for TikTok automation that's much more reliable than browser automation. 