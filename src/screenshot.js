const puppeteer = require('puppeteer');

async function takeScreenshot(notionUrl) {
  let browser;
  
  try {
    console.log('🚀 Launching browser for screenshot...');
    
    browser = await puppeteer.launch({ headless: true });

    const page = await browser.newPage();
    
    // Set viewport for consistent screenshots
    await page.setViewport({ 
      width: 1200, 
      height: 800,
      deviceScaleFactor: 1
    });
    
    await page.goto(notionUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // A login screen or empty shell is not a report. Wait for visible report data.
    await page.waitForFunction(() => {
      const blocks = document.querySelectorAll('.notion-page-content, [data-block-id], .notion-page-block');
      return Array.from(blocks).some(block => {
        const { width, height } = block.getBoundingClientRect();
        return width > 0 && height > 0 && block.innerText?.includes('| Metric | Figure |');
      });
    }, { timeout: 30000 });

    // Try to remove any popups, overlays, or cookie banners
    try {
      await page.evaluate(() => {
        // Remove common popup and overlay elements
        const selectors = [
          '[data-testid="cookie-banner"]',
          '.notion-overlay',
          '.notion-popup',
          '[role="dialog"]',
          '.notion-topbar-share-menu',
          '.notion-help-button',
          '[aria-label="Close"]',
          '.notion-cursor',
          '.notion-presence-container'
        ];
        
        selectors.forEach(selector => {
          const elements = document.querySelectorAll(selector);
          elements.forEach(el => {
            try {
              el.remove();
            } catch (e) {
              el.style.display = 'none';
            }
          });
        });

        // Hide any floating elements that might interfere
        const floatingElements = document.querySelectorAll('[style*="position: fixed"], [style*="position: absolute"]');
        floatingElements.forEach(el => {
          if (el.getBoundingClientRect().top < 100) {
            el.style.display = 'none';
          }
        });
      });
    } catch (e) {
      console.log('Note: Could not remove all overlays, proceeding with screenshot');
    }
    
    // Take screenshot - REMOVED quality parameter for PNG
    console.log('📸 Taking screenshot...');
    const screenshot = await page.screenshot({
      type: 'png',
      fullPage: true
      // Note: quality parameter removed as it's not supported for PNG
    });
    
    console.log(`✅ Screenshot taken successfully (${screenshot.length} bytes)`);
    
    return Buffer.from(screenshot);
    
  } catch {
    throw new Error('Report content could not be captured.');
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (closeError) {
        console.log('Note: Browser cleanup had minor issues');
      }
    }
  }
}

module.exports = { takeScreenshot };
