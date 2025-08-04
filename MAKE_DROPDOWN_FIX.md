# Make.com Dropbox Integration Fix

## Problem
When setting up Make.com to work with ZCutter, you might encounter issues with the dropdown not showing clip data or getting "path/not_found" errors from Dropbox.

## Solution

### **Step 1: Set Up Debug Webhook**
1. **In Make.com, add a new "Set up a webhook" module**
2. **Use this URL**: `https://your-zcutter-domain.com/api/debug-webhook-received`
3. **Test the webhook** by sending a test from ZCutter

### **Step 2: Test the Webhook**
1. **Go to ZCutter** → Automation page
2. **Click "Test Webhook"** with your debug webhook URL
3. **Check Make.com** - the debug webhook should show you exactly what data is received

### **Step 3: Check the Webhook Data**
**Look at the debug webhook output. You should see something like:**
```json
{
  "clipId": "1749823846835_2tf7frvx5_1",
  "title": "Clip 1 + Original Video Title",
  "clipUrl": "/clips/1749823846835_2tf7frvx5_1.mp4",
  "thumbnail": "https://dl.dropboxusercontent.com/...",
  "scheduledTime": "2024-01-15T10:30:00.000Z",
  "caption": "Amazing clip! 🎬",
  "hashtags": ["#viral", "#fyp", "#trending"],
  "status": "scheduled",
  "createdAt": "2024-01-15T09:00:00.000Z"
}
```

### **Step 4: Fix Dropbox Path Issues**

If you're getting "path/not_found" errors from Dropbox, the issue is likely that Make.com is trying to access Dropbox files directly using the `clipUrl` path.

**Solution: Use the Download URL Endpoint**

Instead of using the `clipUrl` directly in Make.com, use this endpoint to get a temporary download URL:

1. **In Make.com, add an HTTP module** before your Dropbox module
2. **Configure it as follows:**
   - **Method**: GET
   - **URL**: `https://your-zcutter-domain.com/api/get-clip-download-url?clipId={{1.clipId}}`
   - **Parse the response** to get the `downloadUrl` field

3. **Use the download URL** in your Dropbox module:
   - **File path**: `{{2.downloadUrl}}` (assuming the HTTP module is step 2)

### **Step 5: Alternative - Use Direct Dropbox Paths**

If you prefer to use Dropbox directly, make sure the paths are correct:

1. **The clipUrl format should be**: `/clips/clipId.mp4`
2. **In Make.com Dropbox module**:
   - **File path**: `{{1.clipUrl}}`
   - **Make sure the path starts with `/`**

### **Step 6: Test Your Setup**

1. **Schedule a clip** in ZCutter
2. **Check Make.com execution history**
3. **Verify the file is processed correctly**

## Common Issues and Solutions

### **Issue 1: Dropbox "path/not_found" Error**
**Symptoms**: Error message like `{"error_summary": "path/not_found/...", "error": {".tag": "path", "path": {".tag": "not_found"}}}`

**Causes**:
- The clip file doesn't exist in Dropbox
- The path format is incorrect
- Make.com is using the wrong path format

**Solutions**:
1. **Use the download URL endpoint** (recommended)
2. **Check that clips exist** in your Dropbox `/clips` folder
3. **Verify the clipId** in the webhook data matches an actual file

### **Issue 2: Dropdown Not Showing Data**
**Symptoms**: Make.com dropdown is empty or shows "No data"

**Solutions**:
1. **Check webhook data format** using the debug webhook
2. **Verify field names** match what Make.com expects
3. **Use the correct data mapping** in your Make.com scenario

### **Issue 3: Webhook Not Receiving Data**
**Symptoms**: Make.com webhook shows no data received

**Solutions**:
1. **Check webhook URL** in ZCutter settings
2. **Test webhook** from ZCutter Automation page
3. **Check webhook logs** in Make.com

## Debugging Steps

1. **Set up the debug webhook** to see the exact data
2. **Check ZCutter logs** for any errors
3. **Verify Dropbox file existence** using the debug endpoint
4. **Test with a known working clip** first

## Example Make.com Scenario

```
1. Webhook (receives clip data)
2. HTTP Request (gets download URL)
   - URL: https://your-domain.com/api/get-clip-download-url?clipId={{1.clipId}}
3. Dropbox (downloads file)
   - File path: {{2.downloadUrl}}
4. TikTok (uploads video)
   - File: {{3.file}}
```

This approach ensures that Make.com gets a valid, temporary download URL that will work reliably with Dropbox. 