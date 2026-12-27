const { Client } = require('@notionhq/client');

const notion = new Client({
  auth: process.env.NOTION_TOKEN,
  // Keep the configured database parent until a data-source migration is approved.
  notionVersion: '2022-06-28',
  retry: { maxRetries: 0 },
  logger: () => {}, // Provider payloads must stay out of scheduled job logs.
});

// Notion's character limit for a single rich text object (like in a code block)
const NOTION_BLOCK_CHAR_LIMIT = 2000;

async function createNotionPage(reportContent) {
  try {
    console.log('📝 Creating Notion page with new chunking logic...');
    
    const currentDate = new Date();
    const dateString = currentDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric', 
      month: 'long',
      day: 'numeric'
    });

    // --- 1. Define Page Properties ---
    const pageProperties = {
      Title: {
        title: [
          {
            text: {
              content: `🎯 AIXBT Tracker Report - ${dateString}`,
            },
          },
        ],
      },
      Date: {
        date: {
          start: currentDate.toISOString().split('T')[0],
        },
      },
      Status: {
        select: {
          name: "Published",
        },
      }
    };

    // --- 2. Clean Report Content ---
    let finalReportContent = reportContent;
    const reportStartIndex = reportContent.indexOf('# 📊 AIXBT Tracker Report');
    if (reportStartIndex > 0) {
        console.log('Trimming conversational text from the beginning of the report.');
        finalReportContent = reportContent.substring(reportStartIndex);
    }

    // --- 3. Split Content into Chunks to Respect API Limits ---
    if (!finalReportContent.trim()) throw new Error('Report has no content.');
    const contentChunks = [];
    let currentChunk = '';
    // Preserve line breaks. Split overlong lines at code point boundaries.
    for (const line of finalReportContent.split(/(?<=\n)/)) {
      if (currentChunk && currentChunk.length + line.length > NOTION_BLOCK_CHAR_LIMIT) {
        contentChunks.push(currentChunk);
        currentChunk = '';
      }
      for (const point of line) {
        if (currentChunk.length + point.length > NOTION_BLOCK_CHAR_LIMIT) {
          contentChunks.push(currentChunk);
          currentChunk = '';
        }
        currentChunk += point;
      }
    }
    if (currentChunk) contentChunks.push(currentChunk);
    console.log(`Report content split into ${contentChunks.length} chunks.`);

    // --- 4. Construct Notion Blocks ---
    const initialBlocks = [
      {
        object: 'block',
        type: 'heading_1',
        heading_1: {
          rich_text: [{ type: 'text', text: { content: `📊 AIXBT Crypto Tracker - ${dateString}` } }],
        },
      },
      { object: 'block', type: 'divider', divider: {} }
    ];

    const contentBlocks = contentChunks.map(chunk => ({
      object: 'block',
      type: 'code',
      code: {
        rich_text: [{ type: 'text', text: { content: chunk } }],
        language: 'markdown',
      },
    }));

    const footerBlocks = [
        { object: 'block', type: 'divider', divider: {} },
        {
            object: 'block',
            type: 'paragraph',
            paragraph: {
                rich_text: [
                    {
                        type: 'text',
                        text: { content: `Generated automatically on ${new Date().toLocaleString()} by AIXBT Tracker Bot 🎯` },
                        annotations: { italic: true, color: 'gray' }
                    },
                ],
            },
        },
    ];

    const allBlocks = [...initialBlocks, ...contentBlocks, ...footerBlocks];

    // --- 5. Create the Notion Page ---
    if (allBlocks.length > 100) throw new Error('Report exceeds the single-request limit.');
    console.log(`🏗️ Creating page with ${allBlocks.length} total blocks...`);
    const response = await notion.pages.create({
      parent: { database_id: process.env.NOTION_DATABASE_ID },
      properties: pageProperties,
      children: allBlocks,
    });

    console.log('Created the report page.');
    
    return {
      id: response.id,
      url: response.url,
    };
    
  } catch {
    throw new Error('Report page creation failed.');
  }
}

module.exports = { createNotionPage };
