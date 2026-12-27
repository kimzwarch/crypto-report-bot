const { Api, InputFile } = require('node-telegram-bot-api');

// An ambiguous delivery must be checked before it can be sent again.
const bot = new Api(process.env.TELEGRAM_BOT_TOKEN, { maxRetries: 0, timeoutMs: 60000 });

// Telegram's official character limit for a photo caption
const TELEGRAM_CAPTION_LIMIT = 1024;

/**
 * Escapes special characters in a string for Telegram's Markdown parser.
 * @param {string} text The text to sanitize.
 * @returns {string} The sanitized text.
 */
function escapeMarkdown(text) {
  if (!text) {
    return '';
  }
  const charsToEscape = /([_*`\[])/g;
  return text.replace(charsToEscape, '\\$1');
}

async function sendToTelegram(screenshot, highlights, notionUrl) {
  const chatId = process.env.TELEGRAM_CHAT_ID;
  
  try {
    console.log('📤 Sending report to Telegram...');
    
    const currentDate = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long', 
      day: 'numeric'
    });
    
    const photo = new InputFile(screenshot, { filename: 'report.png', contentType: 'image/png' });
    const header = `🎯 *AIXBT Crypto Tracker - ${currentDate}*\n\n`;
    const footer = `\n\n📊 [View Complete Trading Analysis](${notionUrl})\n\n🤖 _Automated AIXBT tracking system_`;
    
    // Defensive check: If header and footer alone are too long, send a minimal caption.
    if (header.length + footer.length >= TELEGRAM_CAPTION_LIMIT) {
      console.error('❌ Caption is too long due to header/footer length. Sending minimal fallback caption.');
      const minimalCaption = `🎯 *AIXBT Report - ${currentDate}*\n\n[View Full Report](${notionUrl})\n\n(The summary was too long to display)`;
      await bot.sendPhoto({ chat_id: chatId, photo,
          caption: minimalCaption,
          parse_mode: 'Markdown'
      });
      console.log('✅ Fallback report sent to Telegram successfully.');
      return; // Stop execution to prevent errors
    }
    
    // Sanitize the highlights content
    const sanitizedHighlights = escapeMarkdown(highlights);
    let finalHighlights = sanitizedHighlights;
    
    // Calculate the exact available length for highlights
    const availableLength = TELEGRAM_CAPTION_LIMIT - header.length - footer.length;
    
    // Truncate the highlights if they exceed the available space
    if (finalHighlights.length > availableLength) {
      console.log('⚠️ Highlights text is too long, truncating for Telegram...');
      // The ellipsis "..." adds 3 characters.
      finalHighlights = finalHighlights.substring(0, availableLength - 3) + '...';
    }
    
    const caption = header + finalHighlights + footer;
    
    // Send screenshot with the correctly sized caption
    await bot.sendPhoto({ chat_id: chatId, photo,
      caption: caption,
      parse_mode: 'Markdown'
    });
    
    console.log('✅ Report sent to Telegram successfully');
    
  } catch {
    throw new Error('Telegram delivery unconfirmed.');
  }
}

async function sendErrorNotification(errorMessage) {
  await bot.sendMessage({
    chat_id: process.env.TELEGRAM_CHAT_ID,
    text: 'Crypto report interrupted. ' + errorMessage + ' Check both destinations before retrying.'
  });
}

module.exports = { sendToTelegram, sendErrorNotification };
