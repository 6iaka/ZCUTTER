# Cloudflare Tunnel Setup (Alternative)

## Overview
Cloudflare Tunnel is a free alternative to ngrok that doesn't require authentication.

## Step 1: Install Cloudflare Tunnel

```bash
# Install cloudflared
brew install cloudflare/cloudflare/cloudflared
```

## Step 2: Create Tunnel

```bash
# Create tunnel
cloudflared tunnel create zcutter-tunnel

# Get tunnel ID
cloudflared tunnel list
```

## Step 3: Configure Tunnel

Create a config file `~/.cloudflared/config.yml`:

```yaml
tunnel: YOUR_TUNNEL_ID
credentials-file: ~/.cloudflared/YOUR_TUNNEL_ID.json

ingress:
  - hostname: zcutter.your-domain.com
    service: http://localhost:3000
  - service: http_status:404
```

## Step 4: Start Tunnel

```bash
# Start tunnel
cloudflared tunnel run zcutter-tunnel
```

## Step 5: Use in Make.com

In your HTTP module, use:
```
https://zcutter.your-domain.com/api/get-clip-download-url?clipId={{1.clipId}}
```

---

## **🎯 Recommended: Use Direct Dropbox**

The **Direct Dropbox approach** is much simpler and more reliable:

### **✅ Benefits:**
- No local server exposure needed
- More reliable - direct Dropbox access
- Faster - no HTTP request overhead
- Simpler - fewer modules to configure
- More secure - no public URLs needed

### **📋 Quick Setup:**
1. **Webhook** → Receive data from ZCutter
2. **Dropbox** → Download file directly: `/clips/{{1.clipId}}.mp4`
3. **Buffer** → Schedule posts
4. **Router** → Handle success/error
5. **TikTok** → Upload video
6. **Notification** → Success/error alerts

### **🔗 Data Flow:**
```
ZCutter → Webhook → Dropbox → Buffer → TikTok
```

This eliminates the need for HTTP requests entirely and is much more reliable! 