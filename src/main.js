const { generateCryptoReport } = require('./grok-client');
const { createNotionPage } = require('./notion-formatter');
const { takeScreenshot } = require('./screenshot');
const { sendToTelegram } = require('./telegram-bot');

async function runDailyReport() {
  let stage = 'generation';
  try {
    console.log('🚀 Starting daily crypto report generation...');
    
    // 1. Generate report with Grok AI
    console.log('📝 Generating report with Grok AI...');
    const report = await generateCryptoReport();
    
    // 2. Create Notion page with the report
    console.log('📄 Creating Notion page...');
    stage = 'page';
    const notionPage = await createNotionPage(report);
    
    // 3. Take screenshot of the Notion page
    console.log('📸 Taking screenshot...');
    stage = 'image';
    const screenshot = await takeScreenshot(notionPage.url);
    
    // 4. Extract key highlights from the report
    console.log('✨ Extracting highlights...');
    const highlights = extractHighlights(report);
    
    // 5. Send to Telegram group
    console.log('📤 Sending to Telegram...');
    stage = 'delivery';
    await sendToTelegram(screenshot, highlights, notionPage.url);
    
    console.log('✅ Daily crypto report completed successfully!');
    
  } catch {
    // A timeout may follow a successful write. Never replay it on this path.
    const page = stage === 'generation' ? 'not attempted' : stage === 'page' ? 'unconfirmed' : 'created';
    const delivery = stage === 'delivery' ? 'unconfirmed' : 'not attempted';
    const notice = `Failed at ${stage}. Page ${page}. Delivery ${delivery}.`;
    console.error(notice);
    try {
      const { sendErrorNotification } = require('./telegram-bot');
      await sendErrorNotification(notice);
    } catch {
      console.error('Failed to send error notification.');
    }
    process.exit(1);
  }
}

function extractHighlights(report) {
  try {
    const lines = report.split('\n').filter(line => line.trim());
    
    // Look for key trading suggestions and price predictions
    const highlights = lines.filter(line => 
      line.toLowerCase().includes('buy') || 
      line.toLowerCase().includes('sell') || 
      line.toLowerCase().includes('hold') ||
      line.includes('$') ||
      line.toLowerCase().includes('btc') ||
      line.toLowerCase().includes('eth')
    ).slice(0, 5); // Take first 5 relevant lines
    
    return highlights.length > 0 
      ? "Key Highlights:\n" + highlights.join('\n')
      : 'Daily crypto analysis completed. Check the full report for details.';
      
  } catch (error) {
    console.error('Error extracting highlights:', error);
    return 'Daily crypto report generated successfully.';
  }
}

// Run the report
if (require.main === module) {
  runDailyReport();
}

module.exports = { runDailyReport, extractHighlights };
