# Make.com with Dropbox Direct Integration

## Overview
Instead of using HTTP requests to your local server, we'll use Dropbox directly in Make.com. This is more reliable and doesn't require exposing your local server.

## Step 1: Create Make.com Scenario

### 1.1 Create New Scenario
1. **Log into Make.com**
2. **Click "Create a new scenario"**
3. **Name it**: `ZCutter TikTok Automation`
4. **Click "Create"**

### 1.2 Add Webhook Trigger
1. **Click the first module** (the trigger)
2. **Search for "Webhook"**
3. **Select "Webhooks" → "Custom webhook"**
4. **Click "Add"**
5. **Copy the webhook URL** (looks like: `https://hook.eu1.make.com/abc123def456`)
6. **Save this URL** - you'll need it for ZCutter

---

## Step 2: Add Dropbox Module (Download File)

### 2.1 Add Dropbox Module
1. **Click the "+" button** after the webhook
2. **Search for "Dropbox"**
3. **Select "Dropbox" → "Download a file"**

### 2.2 Connect Dropbox Account
1. **Click "Add"** next to Dropbox connection
2. **Follow the OAuth flow**
3. **Authorize Make.com** to access your Dropbox account

### 2.3 Configure Dropbox Download
1. **File path**: `/clips/{{1.clipId}}.mp4`
   - This directly accesses your clip in Dropbox
   - No need for HTTP requests to your local server

### 2.4 Test the Module
1. **Click "Run once"** to test
2. **Check that the file downloads** successfully
3. **Verify the file path** matches your clip structure

---

## Step 3: Add Buffer Module (Scheduling)

### 3.1 Add Buffer Module
1. **Click the "+" button** after Dropbox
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
     "videoFile": "{{2.file}}",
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
1. **Video file**: `{{3.videoFile}}` (from Buffer)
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

## Data Flow Comparison

### Old Flow (HTTP Request)
```
ZCutter → Webhook → HTTP Request → Dropbox → Buffer → TikTok
```

### New Flow (Direct Dropbox)
```
ZCutter → Webhook → Dropbox → Buffer → TikTok
```

### Benefits of Direct Dropbox
- ✅ **No local server exposure** needed
- ✅ **More reliable** - direct Dropbox access
- ✅ **Faster** - no HTTP request overhead
- ✅ **Simpler** - fewer modules to configure
- ✅ **More secure** - no public URLs needed

---

## Module Configuration Summary

| Module | Purpose | Configuration |
|--------|---------|---------------|
| Webhook | Receive data from ZCutter | Custom webhook URL |
| Dropbox | Download video file | Direct file path: `/clips/{{1.clipId}}.mp4` |
| Buffer | Schedule posts | Runs every 5 min, processes 1 at a time |
| Router | Handle success/error | Two routes: Success and Error |
| TikTok | Upload video | Connect TikTok account, configure upload |
| Notification | Alert on results | Email/Slack integration |

---

## Troubleshooting

### Common Issues

#### Issue 1: Dropbox File Not Found
**Solution**:
- Check file path format: `/clips/clipId.mp4`
- Verify clip exists in Dropbox
- Check clipId format in webhook data

#### Issue 2: Dropbox Connection Fails
**Solution**:
- Re-authorize Dropbox connection
- Check Dropbox permissions
- Verify account access

#### Issue 3: TikTok Upload Fails
**Solution**:
- Check TikTok account permissions
- Verify video format (MP4, vertical)
- Check file size limits
- Try manual upload first

---

## Testing Your Setup

### Test Steps
1. **Create a test clip** in ZCutter
2. **Schedule it** for 2 minutes from now
3. **Check Make.com execution history**
4. **Verify TikTok post** appears on your account

### Debugging
If something fails:
1. **Check Make.com execution logs**
2. **Verify webhook data** using debug endpoint
3. **Test Dropbox file access** manually
4. **Check TikTok account** permissions

This approach is much simpler and more reliable than using HTTP requests to your local server! 