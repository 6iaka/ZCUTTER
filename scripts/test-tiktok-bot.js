const fetch = require('node-fetch');

async function testTikTokBot() {
  console.log('🧪 Testing TikTok Bot Setup...\n');

  try {
    // Test credentials endpoint
    console.log('1. Checking TikTok credentials...');
    const credentialsResponse = await fetch('http://localhost:3000/api/get-tiktok-credentials');
    
    if (credentialsResponse.ok) {
      const credentialsData = await credentialsResponse.json();
      if (credentialsData.credentials.isConfigured) {
        console.log('✅ TikTok credentials are configured');
        console.log(`   Username: ${credentialsData.credentials.username}`);
      } else {
        console.log('❌ TikTok credentials are not configured');
        console.log('   Please set TIKTOK_USERNAME and TIKTOK_PASSWORD in your .env file');
        return;
      }
    } else {
      console.log('❌ Could not check TikTok credentials');
      console.log('   Make sure your app is running (npm run dev)');
      return;
    }

    // Test clips endpoint
    console.log('\n2. Checking clips availability...');
    const clipsResponse = await fetch('http://localhost:3000/api/list-clips');
    
    if (clipsResponse.ok) {
      const clipsData = await clipsResponse.json();
      console.log(`✅ Found ${clipsData.clips.length} clips available for automation`);
      
      if (clipsData.clips.length > 0) {
        console.log('   Sample clip:', clipsData.clips[0].title);
      }
    } else {
      console.log('❌ Could not fetch clips');
      console.log('   Make sure you have generated some clips first');
    }

    console.log('\n🎉 TikTok Bot test completed successfully!');
    console.log('\nNext steps:');
    console.log('1. Go to the Automation page in your app');
    console.log('2. Select a clip and try "Post Now"');
    console.log('3. Or schedule posts for later');
    console.log('\nNote: The bot will attempt to log into TikTok when you first try to post');

  } catch (error) {
    console.error('\n❌ TikTok Bot test failed:', error.message);
    console.log('\nTroubleshooting:');
    console.log('1. Make sure your app is running: npm run dev');
    console.log('2. Check your TIKTOK_USERNAME and TIKTOK_PASSWORD in .env');
    console.log('3. Ensure Chrome/Chromium is installed');
    console.log('4. Check the TIKTOK_BOT_SETUP.md guide for more help');
  }
}

// Run the test
testTikTokBot().catch(console.error); 