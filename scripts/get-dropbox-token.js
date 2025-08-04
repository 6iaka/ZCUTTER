const readline = require('readline');
const https = require('https');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

function makeRequest(url, data) {
  return new Promise((resolve, reject) => {
    // Convert data to URL-encoded form data
    const postData = new URLSearchParams(data).toString();
    
    const options = {
      hostname: 'api.dropboxapi.com',
      port: 443,
      path: '/oauth2/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let responseData = '';
      
      res.on('data', (chunk) => {
        responseData += chunk;
      });
      
      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          resolve(parsed);
        } catch (error) {
          reject(new Error(`Failed to parse response: ${responseData}`));
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.write(postData);
    req.end();
  });
}

async function getDropboxRefreshToken() {
  console.log('🔗 Dropbox Refresh Token Generator\n');
  
  try {
    // Get app credentials
    const appKey = await question('Enter your Dropbox App Key (starts with letters/numbers): ');
    const appSecret = await question('Enter your Dropbox App Secret (starts with letters/numbers): ');
    
    console.log('\n📋 Step 1: Open this URL in your browser:');
    console.log(`https://www.dropbox.com/oauth2/authorize?client_id=${appKey}&token_access_type=offline&response_type=code`);
    console.log('\n🔐 Authorize the app and copy the authorization code from the redirect URL.');
    console.log('   The code will be in the URL like: ...?code=YOUR_CODE_HERE');
    
    const authCode = await question('\nEnter the authorization code (not the app key/secret): ');
    
    console.log('\n⏳ Exchanging authorization code for refresh token...');
    
    // Exchange code for refresh token
    const response = await makeRequest('https://api.dropboxapi.com/oauth2/token', {
      code: authCode,
      grant_type: 'authorization_code',
        client_id: appKey,
      client_secret: appSecret
    });

    if (response.refresh_token) {
      console.log('\n✅ Success! Here\'s your refresh token:');
      console.log('\n' + '='.repeat(50));
      console.log(response.refresh_token);
      console.log('='.repeat(50));
      
      console.log('\n📝 Add this to your .env file:');
      console.log(`DROPBOX_REFRESH_TOKEN=${response.refresh_token}`);
      
      if (response.access_token) {
        console.log('\n🔑 Access token (for reference):');
        console.log(response.access_token);
      }
    } else {
      console.error('\n❌ Failed to get refresh token. Response:', response);
    }
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
  } finally {
    rl.close();
  }
}

// Run the script
getDropboxRefreshToken(); 