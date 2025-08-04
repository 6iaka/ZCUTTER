# Make.com Setup Checklist

## ✅ Pre-Setup Checklist
- [ ] Make.com account created
- [ ] ZCutter app running
- [ ] TikTok account ready
- [ ] Dropbox connected to ZCutter

---

## 🔧 Module Setup Checklist

### Module 1: Webhook Trigger
- [ ] Create new scenario named "ZCutter TikTok Automation"
- [ ] Add "Webhooks" → "Custom webhook"
- [ ] Copy webhook URL
- [ ] Test webhook with ZCutter

### Module 2: HTTP Request
- [ ] Add "HTTP" → "Make an HTTP request"
- [ ] Set Method: GET
- [ ] Set URL: `https://your-domain.com/api/get-clip-download-url?clipId={{1.clipId}}`
- [ ] Test module with "Run once"

### Module 3: Buffer
- [ ] Add "Buffer" → "Add an item to a collection"
- [ ] Create collection: "TikTok Posts"
- [ ] Set Key: `{{1.clipId}}`
- [ ] Set Value: JSON with all post data
- [ ] Configure settings: Run every 5 minutes
- [ ] Add filter: scheduledTime <= current time
- [ ] Set limit: 1

### Module 4: Router
- [ ] Add "Router" → "Router"
- [ ] Create route: "Success"
- [ ] Create route: "Error"

### Module 5: TikTok Upload (Success Route)
- [ ] Add "TikTok" → "Upload a video"
- [ ] Connect TikTok account
- [ ] Set video file: `{{3.downloadUrl}}`
- [ ] Set caption: `{{3.caption}}`
- [ ] Set hashtags: `{{3.hashtags}}`

### Module 6: Success Notification
- [ ] Add "Email" or "Slack" module
- [ ] Configure success message
- [ ] Test notification

### Module 7: Error Notification
- [ ] Add "Email" or "Slack" module to Error route
- [ ] Configure error message
- [ ] Test error notification

---

## 🔗 ZCutter Integration Checklist

### Environment Setup
- [ ] Add `MAKE_WEBHOOK_URL` to `.env.local`
- [ ] Restart ZCutter app
- [ ] Test webhook from Automation page

### Testing Flow
- [ ] Create a test clip in ZCutter
- [ ] Schedule it for 2 minutes from now
- [ ] Check Make.com execution history
- [ ] Verify TikTok post appears

---

## 🐛 Troubleshooting Checklist

### If Webhook Not Working
- [ ] Check webhook URL in ZCutter
- [ ] Test webhook from Automation page
- [ ] Verify Make.com scenario is active
- [ ] Check Make.com execution logs

### If Download URL Fails
- [ ] Verify clip exists in Dropbox
- [ ] Check clipId format
- [ ] Test download URL manually
- [ ] Check ZCutter logs

### If TikTok Upload Fails
- [ ] Check TikTok account permissions
- [ ] Verify video format (MP4, vertical)
- [ ] Check file size limits
- [ ] Try manual upload first

### If Buffer Not Processing
- [ ] Check scheduledTime format
- [ ] Verify buffer is running
- [ ] Check filter conditions
- [ ] Test with immediate post

---

## 📊 Monitoring Checklist

### Daily Checks
- [ ] Review Make.com execution history
- [ ] Check for failed posts
- [ ] Verify TikTok posts appear
- [ ] Monitor notification emails

### Weekly Checks
- [ ] Review Buffer collection
- [ ] Check TikTok account status
- [ ] Update captions/hashtags if needed
- [ ] Backup scenario configuration

---

## 🚀 Production Checklist

### Before Going Live
- [ ] Test with multiple clips
- [ ] Verify all notifications work
- [ ] Check error handling
- [ ] Set up monitoring alerts
- [ ] Document any customizations

### Security Checklist
- [ ] Use HTTPS webhook URLs
- [ ] Secure TikTok credentials
- [ ] Monitor for suspicious activity
- [ ] Regular credential rotation

---

## 📝 Configuration Notes

### Webhook Data Structure
```json
{
  "clipId": "1749823846835_2tf7frvx5_1",
  "title": "Amazing Clip Title",
  "clipUrl": "/clips/1749823846835_2tf7frvx5_1.mp4",
  "scheduledTime": "2024-01-15T10:30:00.000Z",
  "caption": "Amazing clip! 🎬 #viral #fyp",
  "hashtags": ["#viral", "#fyp", "#trending"],
  "status": "scheduled",
  "userId": "default_user"
}
```

### Buffer Value Structure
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

### Key Variables
- `{{1.clipId}}` - From webhook
- `{{1.title}}` - From webhook
- `{{1.caption}}` - From webhook
- `{{1.hashtags}}` - From webhook
- `{{1.scheduledTime}}` - From webhook
- `{{2.downloadUrl}}` - From HTTP request
- `{{3.downloadUrl}}` - From Buffer
- `{{3.caption}}` - From Buffer
- `{{3.hashtags}}` - From Buffer

---

## 🎯 Success Criteria

### Working System Should:
- [ ] Receive webhook from ZCutter
- [ ] Download video from Dropbox
- [ ] Schedule posts correctly
- [ ] Upload to TikTok successfully
- [ ] Send success/error notifications
- [ ] Handle multiple posts
- [ ] Process posts at scheduled times

### Performance Metrics:
- [ ] Posts upload within 5 minutes of scheduled time
- [ ] 95%+ success rate
- [ ] Error notifications sent within 1 minute
- [ ] No duplicate posts
- [ ] Proper error handling

---

## 📞 Support Resources

- **Make.com Documentation**: https://www.make.com/en/help
- **TikTok API Docs**: https://developers.tiktok.com/
- **ZCutter Debug Endpoints**: `/api/debug-webhook-received`
- **Make.com Community**: https://community.make.com/

---

**🎉 Once all checkboxes are complete, your TikTok automation will be fully operational!** 