# 🚀 Crypto Report Bot

Automated daily cryptocurrency market analysis system that generates professional reports using Grok AI, formats them in Notion, and distributes via Telegram.

## Features

- 🤖 **AI-Powered Analysis**: Uses Grok AI for comprehensive market analysis
- 📄 **Professional Formatting**: Creates beautiful Notion pages automatically  
- 📸 **Visual Sharing**: Takes screenshots and sends to Telegram
- 💰 **Cost Effective**: ~$5-20/month total cost

## Setup

### 1. Required API Keys

- **Grok API Key**: Get from [X AI Platform](https://x.ai)
- **Notion Integration**: Create at [Notion Developers](https://developers.notion.com)
- **Telegram Bot**: Message @BotFather on Telegram

### 2. Environment Variables

Set these as GitHub Secrets:
GROK_API_KEY=your_grok_api_key
NOTION_TOKEN=your_notion_integration_token
NOTION_DATABASE_ID=your_notion_database_id
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_CHAT_ID=your_telegram_chat_id

### 3. Notion Database Setup

Create a database with these properties:
- **Title** (Title)
- **Date** (Date) 
- **Status** (Select: Draft, Published)

### 4. Test offline

Use Node 24. The tests run against synthetic data and fake clients. They do not require credentials.

```sh
npm ci --ignore-scripts
npm test
```

The job requires a positive USD quote for each configured asset, a populated metrics table and one complete analysis row per asset with the supplied price. A missing quote or incomplete report stops publication. These checks validate report structure and quoted prices. They cannot verify the model’s other claims.

The Notion SDK still uses the existing database ID and the 2022-06-28 API contract. The Telegram transport uses the v2 API and sends explicit PNG files. The offline checks exercise both SDKs through fake transports.

### 5. Live operation

`npm start` is a live job. It can spend API credit, create a Notion page and send a Telegram photo or an error notice. The schedule is intentionally inactive during review. Do not use a live run as a smoke test.

A live run needs a sandboxed browser compatible with the pinned Puppeteer. Use a normal locked install in the approved runner. Verify access to the expected Notion report in staging before enabling a schedule. A login page, empty shell or missing report table stops delivery.

If a run fails, check the recorded stage and both destinations before retrying. A created page does not confirm a Telegram delivery. An unconfirmed write may already exist. Reconcile it first. The job has no automatic resume or cross-run deduplication.
