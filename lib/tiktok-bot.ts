import puppeteer, { Browser, Page } from 'puppeteer';
import { getDropboxClient } from './dropbox';
import { getProfilesManager } from './tiktok-profiles';
import fs from 'fs';
import path from 'path';
import os from 'os';

export interface TikTokPostData {
  clipId: string;
  title: string;
  clipUrl: string;
  thumbnail?: string;
  caption: string;
  hashtags: string[];
  scheduledTime?: string;
}

export interface TikTokBotConfig {
  username: string;
  password: string;
  headless?: boolean;
  userDataDir?: string;
  timeout?: number;
}

export class TikTokBot {
  private browser: Browser | null = null;
  private page: Page | null = null;
  public config: TikTokBotConfig;
  private isLoggedIn = false;
  private sessionDir: string;

  constructor(config: TikTokBotConfig) {
    this.config = {
      headless: true,
      timeout: 30000,
      ...config
    };
    // Create a persistent session directory for this user with timestamp
    const timestamp = Date.now();
    this.sessionDir = path.join(os.tmpdir(), `tiktok-session-${config.username}-${timestamp}`);
  }

  async initialize(): Promise<void> {
    try {
      console.log('🚀 Initializing TikTok bot...');
      
      // Use more human-like browser settings
      const args = [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-features=TranslateUI',
        '--disable-ipc-flooding-protection',
        '--disable-web-security',
        '--disable-features=VizDisplayCompositor',
        '--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      ];

      this.browser = await puppeteer.launch({
        headless: this.config.headless ?? false, // Always show browser for manual login
        args,
        defaultViewport: {
          width: 1280,
          height: 720
        },
        userDataDir: this.sessionDir // Use persistent session directory
      });

      this.page = await this.browser.newPage();
      
      // Set human-like viewport and user agent
      await this.page.setViewport({ width: 1280, height: 720 });
      await this.page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      
      // Add human-like behavior
      await this.page.evaluateOnNewDocument(() => {
        // Override webdriver property
        Object.defineProperty(navigator, 'webdriver', {
          get: () => undefined,
        });
        
        // Override plugins
        Object.defineProperty(navigator, 'plugins', {
          get: () => [1, 2, 3, 4, 5],
        });
        
        // Override languages
        Object.defineProperty(navigator, 'languages', {
          get: () => ['en-US', 'en'],
        });
        
        // Add chrome object
        (window as any).chrome = {
          runtime: {},
        };
        
        // Override permissions
        const originalQuery = window.navigator.permissions.query;
        window.navigator.permissions.query = (parameters) => (
          parameters.name === 'notifications' ?
            Promise.resolve({ state: Notification.permission } as any) :
            originalQuery(parameters)
        );
      });

      console.log('✅ TikTok bot initialized successfully');
      console.log('🌐 Browser window opened - you can see the TikTok page');
      
    } catch (error) {
      console.error('❌ Failed to initialize TikTok bot:', error);
      throw error;
    }
  }

  async login(): Promise<boolean> {
    if (!this.page) {
      throw new Error('Browser not initialized. Call initialize() first.');
    }

    try {
      console.log('Checking if already logged in...');
      
      // First check if we're already logged in
      const alreadyLoggedIn = await this.checkLoginStatus();
      if (alreadyLoggedIn) {
        console.log('Already logged in!');
        this.isLoggedIn = true;
        return true;
      }

      console.log('Not logged in, starting manual login process...');
      
      // Use manual login instead of automated login
      const loginSuccess = await this.manualLogin();
      
      if (loginSuccess) {
        console.log('Login successful!');
        this.isLoggedIn = true;
        return true;
      } else {
        console.log('Login failed');
        return false;
      }

    } catch (error) {
      console.error('Login error:', error);
      return false;
    }
  }

  async postVideo(postData: TikTokPostData): Promise<boolean> {
    if (!this.page || !this.isLoggedIn) {
      throw new Error('Not logged in. Call login() first.');
    }

    try {
      console.log(`🎬 Posting video: ${postData.title}`);

      // Download the video from Dropbox
      const videoPath = await this.downloadVideo(postData.clipUrl);
      if (!videoPath) {
        throw new Error('Failed to download video');
      }

      // Try multiple upload approaches
      let uploadSuccess = false;

      // Approach 1: Try TikTok Creator Studio (more reliable)
      console.log('🎯 Trying TikTok Creator Studio approach...');
      try {
        await this.page.goto('https://www.tiktok.com/creator-center', {
          waitUntil: 'networkidle2',
          timeout: this.config.timeout
        });

        await new Promise(resolve => setTimeout(resolve, 3000));

        // Look for upload button in creator studio
        const creatorStudioSelectors = [
          'a[href*="upload"]',
          'button[data-e2e*="upload"]',
          '[data-e2e="upload-button"]',
          'button:contains("Upload")',
          'button:contains("Create")',
          'a:contains("Upload")',
          'a:contains("Create")'
        ];

        for (const selector of creatorStudioSelectors) {
          try {
            const uploadButton = await this.page.$(selector);
            if (uploadButton) {
              console.log(`✅ Found upload button in creator studio: ${selector}`);
              await uploadButton.click();
              await new Promise(resolve => setTimeout(resolve, 3000));
              break;
            }
          } catch (error) {
            continue;
          }
        }

        // Now try to upload the file
        uploadSuccess = await this.attemptFileUpload(videoPath);
        
        if (uploadSuccess) {
          console.log('✅ Successfully uploaded via Creator Studio');
        }
      } catch (error) {
        console.log('❌ Creator Studio approach failed:', (error as Error).message);
      }

      // Approach 2: Try direct upload page if creator studio failed
      if (!uploadSuccess) {
        console.log('🔄 Trying direct upload page approach...');
        try {
          await this.page.goto('https://www.tiktok.com/upload', {
            waitUntil: 'networkidle2',
            timeout: this.config.timeout
          });

          await new Promise(resolve => setTimeout(resolve, 5000));
          uploadSuccess = await this.attemptFileUpload(videoPath);
          
          if (uploadSuccess) {
            console.log('✅ Successfully uploaded via direct upload page');
          }
        } catch (error) {
          console.log('❌ Direct upload page approach failed:', (error as Error).message);
        }
      }

      // Approach 3: Try mobile upload page
      if (!uploadSuccess) {
        console.log('📱 Trying mobile upload page approach...');
        try {
          // Set mobile user agent
          await this.page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1');
          await this.page.setViewport({ width: 375, height: 667 });
          
          await this.page.goto('https://www.tiktok.com/upload', {
            waitUntil: 'networkidle2',
            timeout: this.config.timeout
          });

          await new Promise(resolve => setTimeout(resolve, 5000));
          uploadSuccess = await this.attemptFileUpload(videoPath);
          
          if (uploadSuccess) {
            console.log('✅ Successfully uploaded via mobile page');
          }
        } catch (error) {
          console.log('❌ Mobile upload page approach failed:', (error as Error).message);
        }
      }

      if (!uploadSuccess) {
        throw new Error('All upload approaches failed - TikTok interface may have changed significantly');
      }

      // Wait for video to process
      console.log('⏳ Waiting for video to process...');
      await new Promise(resolve => setTimeout(resolve, 15000));

      // Try to fill in caption
      const captionSuccess = await this.attemptCaptionEntry(postData.caption, postData.hashtags);
      
      if (captionSuccess) {
        console.log('✅ Caption added successfully');
      } else {
        console.log('⚠️ Could not add caption, continuing without it');
      }

      // Wait a bit for processing
      await new Promise(resolve => setTimeout(resolve, 3000));

      // Try to post the video
      const postSuccess = await this.attemptPostSubmission();
      
      if (postSuccess) {
        console.log('✅ Video posted successfully!');
      } else {
        console.log('⚠️ Could not confirm post success, but video may have been posted');
      }

      // Clean up downloaded file
      try {
        fs.unlinkSync(videoPath);
      } catch (cleanupError) {
        console.warn('⚠️ Failed to clean up video file:', cleanupError);
      }

      return postSuccess;

    } catch (error) {
      console.error('❌ Error posting video:', error);
      return false;
    }
  }

  private async attemptFileUpload(videoPath: string): Promise<boolean> {
    if (!this.page) return false;
    
    console.log('🔍 Attempting file upload...');
    
    // Analyze page structure
    const pageAnalysis = await this.page.evaluate(() => {
      return {
        url: window.location.href,
        title: document.title,
        inputs: Array.from(document.querySelectorAll('input')).map(input => ({
          type: input.type,
          accept: input.accept,
          id: input.id,
          className: input.className,
          dataE2e: input.getAttribute('data-e2e')
        })),
        buttons: Array.from(document.querySelectorAll('button')).map(button => ({
          text: button.innerText,
          className: button.className,
          dataE2e: button.getAttribute('data-e2e')
        }))
      };
    });

    console.log('📄 Page analysis:', JSON.stringify(pageAnalysis, null, 2));

    // Try multiple file input selectors
    const fileInputSelectors = [
      'input[type="file"]',
      '[data-e2e="upload-input"]',
      '[data-e2e="upload-file"]',
      'input[accept*="video"]',
      'input[accept*="mp4"]',
      '[class*="upload"] input[type="file"]',
      '[class*="file"] input[type="file"]',
      'input[type="file"][multiple]',
      'input[type="file"]:not([multiple])'
    ];

    for (const selector of fileInputSelectors) {
      try {
        console.log(`🔍 Trying file input selector: ${selector}`);
        const fileInput = await this.page.$(selector);
        if (fileInput) {
          console.log(`✅ Found file input with selector: ${selector}`);
          await (fileInput as any).uploadFile(videoPath);
          console.log('✅ Video file uploaded via file input');
          return true;
        }
      } catch (error) {
        console.log(`❌ Selector ${selector} failed:`, (error as Error).message);
        continue;
      }
    }

    // Try drag and drop approach
    console.log('🔄 Trying drag and drop approach...');
    const uploadAreaSelectors = [
      '[data-e2e="upload-area"]',
      '[class*="upload"]',
      '[class*="drop"]',
      '[class*="drag"]',
      'div[role="button"]',
      'button[aria-label*="upload"]',
      'button[aria-label*="video"]',
      '[data-e2e="upload"]',
      '[data-e2e="dropzone"]'
    ];

    for (const selector of uploadAreaSelectors) {
      try {
        const uploadArea = await this.page.$(selector);
        if (uploadArea) {
          console.log(`🎯 Found upload area: ${selector}`);
          await uploadArea.click();
          await new Promise(resolve => setTimeout(resolve, 2000));
          
          // Check if file input appeared
          for (const fileSelector of fileInputSelectors) {
            const fileInput = await this.page.$(fileSelector);
            if (fileInput) {
              console.log(`✅ Found file input after clicking: ${fileSelector}`);
              await (fileInput as any).uploadFile(videoPath);
              console.log('✅ Video file uploaded via drag and drop');
              return true;
            }
          }
        }
      } catch (error) {
        continue;
      }
    }

    console.log('❌ All file upload attempts failed');
    return false;
  }

  private async attemptCaptionEntry(caption: string, hashtags: string[]): Promise<boolean> {
    if (!this.page) return false;
    
    console.log('📝 Attempting to add caption...');
    
    const captionSelectors = [
      '[data-e2e="video-caption"] textarea',
      '[data-e2e="video-caption"] input',
      '[contenteditable="true"]',
      'textarea[placeholder*="caption"]',
      'textarea[placeholder*="description"]',
      'input[placeholder*="caption"]',
      'input[placeholder*="description"]',
      '[data-e2e="caption"] textarea',
      '[data-e2e="caption"] input'
    ];

    for (const selector of captionSelectors) {
      try {
        console.log(`🔍 Trying caption selector: ${selector}`);
        const captionElement = await this.page.$(selector);
        if (captionElement) {
          console.log(`✅ Found caption element with selector: ${selector}`);
          const fullCaption = `${caption}\n\n${hashtags.join(' ')}`;
          await captionElement.click();
          await captionElement.type(fullCaption);
          console.log('✅ Caption added');
          return true;
        }
      } catch (error) {
        console.log(`❌ Caption selector ${selector} failed:`, (error as Error).message);
        continue;
      }
    }

    console.log('❌ Could not find caption field');
    return false;
  }

  private async attemptPostSubmission(): Promise<boolean> {
    if (!this.page) return false;
    
    console.log('🚀 Attempting to post video...');
    
    const postButtonSelectors = [
      'button[data-e2e="upload-button"]',
      'button[data-e2e="post-button"]',
      'button[type="submit"]',
      'button:contains("Post")',
      'button:contains("Upload")',
      'button:contains("Share")',
      '[data-e2e="post"]',
      '[data-e2e="upload"]',
      'button[class*="post"]',
      'button[class*="upload"]'
    ];

    for (const selector of postButtonSelectors) {
      try {
        console.log(`🔍 Trying post button selector: ${selector}`);
        const postButton = await this.page.$(selector);
        if (postButton) {
          console.log(`✅ Found post button with selector: ${selector}`);
          await postButton.click();
          console.log('✅ Post button clicked');
          
          // Wait for post to complete
          await new Promise(resolve => setTimeout(resolve, 15000));
          
          // Check for success indicators
          const isPosted = await this.page.evaluate(() => {
            const successIndicators = [
              'text="Posted successfully"',
              'text="Video uploaded"',
              'text="Success"',
              '[class*="success"]',
              '[class*="posted"]',
              '[data-e2e="post-success"]',
              '[data-e2e="upload-success"]'
            ];

            const failureIndicators = [
              'text="Error"',
              'text="Failed"',
              'text="Try again"',
              '[class*="error"]',
              '[class*="failed"]'
            ];

            // Check for success indicators
            for (const indicator of successIndicators) {
              if (document.querySelector(indicator)) {
                return true;
              }
            }

            // Check for failure indicators
            for (const indicator of failureIndicators) {
              if (document.querySelector(indicator)) {
                return false;
              }
            }

            // If no clear indicators, check if we're still on upload page
            const currentUrl = window.location.href;
            return !currentUrl.includes('/upload');
          });

          if (isPosted) {
            console.log('✅ Video posted successfully!');
            return true;
          } else {
            console.log('⚠️ Could not confirm post success');
            return false;
          }
        }
      } catch (error) {
        console.log(`❌ Post button selector ${selector} failed:`, (error as Error).message);
        continue;
      }
    }

    console.log('❌ Could not find post button');
    return false;
  }

  private async downloadVideo(clipUrl: string): Promise<string | null> {
    try {
      const dbx = await getDropboxClient();
      
      // Get temporary download link
      const tempLinkResponse = await dbx.filesGetTemporaryLink({
        path: clipUrl
      });
      
      const downloadUrl = tempLinkResponse.result.link;
      
      // Download the video
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error(`Failed to download video: ${response.statusText}`);
      }
      
      const buffer = await response.arrayBuffer();
      
      // Save to temporary file
      const tempDir = os.tmpdir();
      const fileName = `tiktok-upload-${Date.now()}.mp4`;
      const filePath = path.join(tempDir, fileName);
      
      fs.writeFileSync(filePath, Buffer.from(buffer));
      
      console.log(`Video downloaded to: ${filePath}`);
      return filePath;
      
    } catch (error) {
      console.error('Error downloading video:', error);
      return null;
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      try {
        await this.browser.close();
        console.log('✅ TikTok bot browser closed');
      } catch (error) {
        console.warn('⚠️ Error closing browser:', error);
      }
      
      // Clean up session directory
      try {
        if (fs.existsSync(this.sessionDir)) {
          fs.rmSync(this.sessionDir, { recursive: true, force: true });
          console.log('🧹 Cleaned up session directory');
        }
      } catch (error) {
        console.warn('⚠️ Error cleaning up session directory:', error);
      }
      
      this.browser = null;
      this.page = null;
      this.isLoggedIn = false;
    }
  }

  isReady(): boolean {
    return this.browser !== null && this.page !== null && this.isLoggedIn;
  }

  getLoginStatus(): { browser: boolean; page: boolean; isLoggedIn: boolean } {
    return {
      browser: this.browser !== null,
      page: this.page !== null,
      isLoggedIn: this.isLoggedIn
    };
  }

  getCredentials(): { username: string; password: string } {
    return {
      username: this.config.username,
      password: this.config.password
    };
  }

  private async handleRateLimit(): Promise<void> {
    if (!this.page) return;
    
    console.log('Rate limit or suspicious activity detected, waiting...');
    
    // Check for rate limit indicators
    const rateLimitSelectors = [
      '[class*="rate-limit"]',
      '[class*="suspicious"]',
      '[class*="blocked"]',
      '[class*="temporary"]',
      'text="Too many requests"',
      'text="Please wait"',
      'text="Try again later"'
    ];

    let isRateLimited = false;
    for (const selector of rateLimitSelectors) {
      try {
        const element = await this.page.$(selector);
        if (element) {
          console.log(`Rate limit detected with selector: ${selector}`);
          isRateLimited = true;
          break;
        }
      } catch (error) {
        // Continue checking
      }
    }

    if (isRateLimited) {
      // Wait with exponential backoff
      const waitTime = Math.min(30000 + Math.random() * 60000, 300000); // 30s to 5 minutes
      console.log(`Waiting ${Math.round(waitTime / 1000)} seconds due to rate limiting...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  private async addHumanBehavior(): Promise<void> {
    if (!this.page) return;
    
    // Add random mouse movements
    const viewport = await this.page.viewport();
    if (viewport) {
      for (let i = 0; i < 3; i++) {
        const x = Math.random() * viewport.width;
        const y = Math.random() * viewport.height;
        await this.page.mouse.move(x, y);
        await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 200));
      }
    }

    // Add random scrolling
    await this.page.evaluate(() => {
      window.scrollBy(0, Math.random() * 100 - 50);
    });
    await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));
  }

  async checkLoginStatus(): Promise<boolean> {
    if (!this.page) {
      return false;
    }

    try {
      // Navigate to TikTok main page
      await this.page.goto('https://www.tiktok.com', {
        waitUntil: 'networkidle2',
        timeout: this.config.timeout
      });

      await new Promise(resolve => setTimeout(resolve, 3000));

      // Check current URL first
      const currentUrl = this.page.url();
      console.log(`🔍 Current URL: ${currentUrl}`);

      // If we're on a login page, we're definitely not logged in
      if (currentUrl.includes('/login') || currentUrl.includes('/signin')) {
        console.log('❌ Currently on login page - not logged in');
        return false;
      }

      // Check for logged-in indicators
      const loggedInSelectors = [
        '[data-e2e="profile-icon"]',
        '[data-e2e="upload-icon"]',
        '[data-e2e="home-icon"]',
        'a[href="/upload"]',
        'a[href="/foryou"]',
        '[class*="profile"]',
        '[class*="avatar"]',
        '[data-e2e="profile"]',
        '[data-e2e="avatar"]',
        'img[alt*="profile"]',
        'img[alt*="avatar"]'
      ];

      for (const selector of loggedInSelectors) {
        try {
          const element = await this.page.$(selector);
          if (element) {
            console.log(`✅ Found logged-in indicator: ${selector}`);
            return true;
          }
        } catch (error) {
          // Continue checking
        }
      }

      // Additional check: look for logout button or user menu
      const logoutSelectors = [
        '[data-e2e="logout"]',
        'a[href*="logout"]',
        'button[aria-label*="logout"]',
        '[class*="logout"]',
        '[class*="signout"]'
      ];
      
      for (const selector of logoutSelectors) {
        try {
          const element = await this.page.$(selector);
          if (element) {
            console.log(`✅ Found logout option: ${selector}`);
            return true;
          }
        } catch (error) {
          // Continue checking
        }
      }

      // Try to navigate to upload page to test login
      console.log('🔍 Testing login by navigating to upload page...');
      await this.page.goto('https://www.tiktok.com/upload', {
        waitUntil: 'networkidle2',
        timeout: this.config.timeout
      });

      await new Promise(resolve => setTimeout(resolve, 3000));

      const uploadPageUrl = this.page.url();
      console.log(`🔍 Upload page URL: ${uploadPageUrl}`);

      // If we're redirected to login, we're not logged in
      if (uploadPageUrl.includes('/login') || uploadPageUrl.includes('/signin')) {
        console.log('❌ Redirected to login page - not logged in');
        return false;
      }

      // If we're still on upload page, we might be logged in
      if (uploadPageUrl.includes('/upload')) {
        console.log('✅ Successfully reached upload page - logged in');
        return true;
      }

      console.log('❌ Could not determine login status');
      return false;
    } catch (error) {
      console.error('❌ Error checking login status:', error);
      return false;
    }
  }

  async manualLogin(): Promise<boolean> {
    if (!this.page) {
      throw new Error('Browser not initialized');
    }

    try {
      console.log('🔐 Starting manual login process...');
      console.log('📝 Please log in manually in the browser window that opens.');
      console.log('💡 The bot will wait for you to complete the login process.');

      // Navigate to TikTok login page
      await this.page.goto('https://www.tiktok.com/login', {
        waitUntil: 'networkidle2',
        timeout: this.config.timeout
      });

      console.log('🌐 Browser window opened - please complete login manually');
      console.log('⏳ Waiting for manual login...');

      // Wait for manual login (up to 10 minutes)
      for (let i = 0; i < 600; i++) { // 10 minutes
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Check if login was successful
        const isLoggedIn = await this.checkLoginStatus();
        if (isLoggedIn) {
          console.log('✅ Manual login successful!');
          this.isLoggedIn = true;
          return true;
        }

        // Show progress every 30 seconds
        if (i % 30 === 0) {
          const minutes = Math.floor(i / 60);
          const seconds = i % 60;
          console.log(`⏳ Still waiting for login... (${minutes}:${seconds.toString().padStart(2, '0')})`);
          console.log('💡 Tip: Make sure you complete the login process in the browser window');
          console.log('💡 Tip: After logging in, try navigating to https://www.tiktok.com/upload');
        }

        // Check if we're still on a login page
        const currentUrl = this.page.url();
        if (!currentUrl.includes('/login') && !currentUrl.includes('/signin')) {
          console.log('🔍 Detected navigation away from login page, checking login status...');
          const loginCheck = await this.checkLoginStatus();
          if (loginCheck) {
            console.log('✅ Login detected after navigation!');
            this.isLoggedIn = true;
            return true;
          }
        }
      }

      console.log('❌ Manual login timeout - please try again');
      console.log('💡 Make sure you completed the login process in the browser window');
      console.log('💡 Try logging in manually and then restart the automation');
      return false;

    } catch (error) {
      console.error('❌ Error during manual login:', error);
      return false;
    }
  }
}

// Singleton instance for the bot
let botInstance: TikTokBot | null = null;

export async function getTikTokBot(userId?: string): Promise<TikTokBot> {
  let username = process.env.TIKTOK_USERNAME || '';
  let password = process.env.TIKTOK_PASSWORD || '';

  console.log('🔑 Getting TikTok bot credentials...');
  console.log('UserId provided:', userId);
  console.log('Environment username:', username ? 'SET' : 'NOT SET');
  console.log('Environment password:', password ? 'SET' : 'NOT SET');

  // If userId is provided, try to get credentials from profiles
  if (userId) {
    try {
      console.log('📋 Attempting to get profile credentials for user:', userId);
      const profilesManager = getProfilesManager();
      const activeProfile = await profilesManager.getActiveProfile(userId);
      
      if (activeProfile) {
        console.log('✅ Found active profile:', activeProfile.name);
        const credentials = await profilesManager.getProfileCredentials(activeProfile.id, userId);
        if (credentials) {
          username = credentials.username;
          password = credentials.password;
          console.log(`🔐 Using TikTok profile: ${activeProfile.name}`);
        } else {
          console.log('❌ No credentials found for active profile');
        }
      } else {
        console.log('❌ No active profile found for user:', userId);
      }
    } catch (error) {
      console.warn('⚠️ Failed to get profile credentials, falling back to environment variables:', error);
    }
  }

  console.log('🔑 Final credentials - Username:', username ? 'SET' : 'NOT SET', 'Password:', password ? 'SET' : 'NOT SET');

  if (!username || !password) {
    throw new Error('TikTok credentials not configured. Set up a TikTok profile in the automation settings or set TIKTOK_USERNAME and TIKTOK_PASSWORD environment variables.');
  }

  // Check if we need to recreate the bot instance (different credentials or no instance)
  const shouldRecreate = !botInstance || 
                        botInstance.config.username !== username || 
                        botInstance.config.password !== password;

  if (shouldRecreate) {
    console.log('🔄 Creating new TikTok bot instance...');
    
    // Close existing instance if it exists
    if (botInstance) {
      try {
        await botInstance.close();
      } catch (error) {
        console.warn('⚠️ Error closing existing bot instance:', error);
      }
    }

    const config: TikTokBotConfig = {
      username,
      password,
      headless: process.env.NODE_ENV === 'production',
      timeout: 30000
    };

    botInstance = new TikTokBot(config);
    
    try {
      await botInstance.initialize();
      const loginSuccess = await botInstance.login();
      
      if (!loginSuccess) {
        console.log('❌ Failed to login to TikTok');
        throw new Error('Failed to login to TikTok. Please check your credentials or complete manual login.');
      }
    } catch (error) {
      console.error('❌ Error initializing TikTok bot:', error);
      throw error;
    }
  } else {
    console.log('✅ Using existing TikTok bot instance');
  }

  return botInstance!;
}

export async function closeTikTokBot(): Promise<void> {
  if (botInstance) {
    await botInstance.close();
    botInstance = null;
  }
} 