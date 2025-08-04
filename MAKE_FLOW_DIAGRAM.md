# Make.com Flow Diagram

```
ZCutter App                    Make.com Scenario                    TikTok
     │                              │                                │
     │                              │                                │
     │  1. Schedule Post            │                                │
     │  ┌─────────────────┐         │                                │
     │  │  Automation     │         │                                │
     │  │     Page        │         │                                │
     │  └─────────────────┘         │                                │
     │           │                  │                                │
     │           │                  │                                │
     │           ▼                  │                                │
     │  ┌─────────────────┐         │                                │
     │  │  Webhook Call   │         │                                │
     │  │   POST /api/    │         │                                │
     │  └─────────────────┘         │                                │
     │           │                  │                                │
     │           │                  │                                │
     │           ▼                  │                                │
     │                              │                                │
     │                              │  ┌─────────────────────────┐    │
     │                              │  │     1. Webhook         │    │
     │                              │  │      Trigger           │    │
     │                              │  │                        │    │
     │                              │  │  Receives:             │    │
     │                              │  │  - clipId             │    │
     │                              │  │  - title              │    │
     │                              │  │  - caption            │    │
     │                              │  │  - hashtags           │    │
     │                              │  │  - scheduledTime      │    │
     │                              │  └─────────────────────────┘    │
     │                              │           │                    │
     │                              │           ▼                    │
     │                              │  ┌─────────────────────────┐    │
     │                              │  │     2. HTTP Request    │    │
     │                              │  │                        │    │
     │                              │  │  GET /api/get-clip-    │    │
     │                              │  │  download-url?clipId=  │    │
     │                              │  │                        │    │
     │                              │  │  Returns:              │    │
     │                              │  │  - downloadUrl         │    │
     │                              │  └─────────────────────────┘    │
     │                              │           │                    │
     │                              │           ▼                    │
     │                              │  ┌─────────────────────────┐    │
     │                              │  │     3. Buffer          │    │
     │                              │  │                        │    │
     │                              │  │  Stores post data      │    │
     │                              │  │  Runs every 5 min      │    │
     │                              │  │  Checks scheduledTime  │    │
     │                              │  └─────────────────────────┘    │
     │                              │           │                    │
     │                              │           ▼                    │
     │                              │  ┌─────────────────────────┐    │
     │                              │  │     4. Router          │    │
     │                              │  │                        │    │
     │                              │  │  Success Route         │    │
     │                              │  │  Error Route           │    │
     │                              │  └─────────────────────────┘    │
     │                              │           │                    │
     │                              │           ▼                    │
     │                              │  ┌─────────────────────────┐    │
     │                              │  │     5. TikTok Upload   │    │
     │                              │  │                        │    │
     │                              │  │  - Video file          │    │
     │                              │  │  - Caption             │    │
     │                              │  │  - Hashtags            │    │
     │                              │  └─────────────────────────┘    │
     │                              │           │                    │
     │                              │           ▼                    │
     │                              │  ┌─────────────────────────┐    │
     │                              │  │     6. Notification    │    │
     │                              │  │                        │    │
     │                              │  │  Success: Email/Slack  │    │
     │                              │  │  Error: Error Alert    │    │
     │                              │  └─────────────────────────┘    │
     │                              │                                │
     │                              │                                │
     │                              │                                │  ┌─────────────────┐
     │                              │                                │  │   TikTok Feed   │
     │                              │                                │  │                 │
     │                              │                                │  │  Your video     │
     │                              │                                │  │  appears here   │
     │                              │                                │  └─────────────────┘
```

## Data Flow Explanation

### Step 1: ZCutter Schedules Post
- User selects clip in ZCutter
- Sets caption and hashtags
- Chooses "Post Now" or scheduled time
- ZCutter sends webhook to Make.com

### Step 2: Make.com Receives Webhook
- Webhook module receives the data
- Contains: clipId, title, caption, hashtags, scheduledTime
- Triggers the rest of the workflow

### Step 3: HTTP Request Gets Download URL
- Makes GET request to ZCutter API
- Gets temporary Dropbox download URL
- This URL will be used to download the video

### Step 4: Buffer Stores and Schedules
- Stores all post data in Buffer collection
- Buffer runs every 5 minutes
- Checks if scheduledTime has passed
- Processes one post at a time

### Step 5: Router Handles Success/Error
- Routes to success or error path
- Success: Continue to TikTok upload
- Error: Send error notification

### Step 6: TikTok Upload
- Downloads video from Dropbox URL
- Uploads to TikTok with caption and hashtags
- Sets privacy settings

### Step 7: Notification
- Success: Sends success notification
- Error: Sends error alert
- Both via Email or Slack

## Key Benefits

1. **Reliable**: No browser automation issues
2. **Scalable**: Handle multiple accounts
3. **Scheduled**: Posts at exact times
4. **Monitored**: Success/failure notifications
5. **Flexible**: Easy to modify and extend

## Module Configuration Summary

| Module | Purpose | Configuration |
|--------|---------|---------------|
| Webhook | Receive data from ZCutter | Custom webhook URL |
| HTTP | Get download URL | GET request to ZCutter API |
| Buffer | Schedule posts | Runs every 5 min, processes 1 at a time |
| Router | Handle success/error | Two routes: Success and Error |
| TikTok | Upload video | Connect TikTok account, configure upload |
| Notification | Alert on results | Email/Slack integration |

This flow ensures reliable, scheduled TikTok posting with proper error handling and monitoring. 