const axios = require('axios');

// CoinGecko uses asset IDs for requests. Display symbols can differ.
const ASSETS = {
  bitcoin: 'BTC', ethereum: 'ETH', solana: 'SOL', near: 'NEAR', 'internet-computer': 'ICP',
  'curve-dao-token': 'CRV', hive: 'HIVE', 'avalanche-2': 'AVAX', chainlink: 'LINK',
  dogecoin: 'DOGE', floki: 'FLOKI', cardano: 'ADA', binancecoin: 'BNB',
  ripple: 'XRP', 'the-open-network': 'GRAM', polkadot: 'DOT', uniswap: 'UNI'
};
const COIN_LIST = Object.keys(ASSETS);

/**
 * Fetches live price data from the CoinGecko API.
 */
async function getLiveCoinData() {
    console.log('Fetching live cryptocurrency prices from CoinGecko...');
    try {
        const response = await axios.get('https://api.coingecko.com/api/v3/simple/price', {
            timeout: 30000,
            params: {
                ids: COIN_LIST.join(','),
                vs_currencies: 'usd',
            }
        });
        console.log('Successfully fetched live price data.');
        return response.data;
    } catch {
        console.error('Could not fetch live prices.');
        return null;
    }
}

function priceRows(prices) {
  return COIN_LIST.map(id => {
    const usd = prices?.[id]?.usd;
    if (!Number.isFinite(usd) || usd <= 0) {
      throw new Error('Incomplete price feed. No market report was generated.');
    }
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency', currency: 'USD', minimumFractionDigits: 2,
      maximumFractionDigits: usd < 0.01 ? 8 : 2
    }).format(usd);
    return [ASSETS[id], formatted];
  });
}

function tableRows(report, header, width) {
  const lines = report.split(/\r?\n/).map(line => line.trim());
  const start = lines.findIndex(line => line.startsWith(header));
  if (start < 0) return [];
  const rows = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith('|')) break;
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim());
    if (cells.every(cell => /^:?-{3,}:?$/.test(cell))) continue;
    if (cells.length !== width || cells.some(cell => !cell || /^\[(AI to |Fetch |Explain |List )/i.test(cell))) {
      return [];
    }
    rows.push(cells);
  }
  return rows;
}

function validReport(report, prices) {
  if (!tableRows(report, '| Metric | Figure |', 5).length) return false;
  const rows = tableRows(report, '| Coin | Current Price |', 8);
  return rows.length === prices.length && prices.every(([symbol, price]) =>
    rows.some(([coin, value]) => coin === symbol && value === price));
}

async function generateCryptoReport() {
    const currentDate = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });

    // --- STEP 1: FETCH REAL-TIME DATA ---
    const prices = priceRows(await getLiveCoinData());

    // --- STEP 2: BUILD THE PROMPT WITH LIVE DATA ---
    const mainPriceTable = prices.map(([symbol, price]) =>
      `| ${symbol} | ${price} | [AI to predict] | [AI to recommend] | [AI to justify] | [AI to predict] | [AI to recommend] | [AI to justify] |`
    ).join('\n');

    const prompt = `
  You are AIXBT, a crypto analyst. Generate a daily crypto market report.

  **MANDATORY INSTRUCTIONS:**
  1.  **USE REAL-TIME DATA**: Fetch current data for the "Key Market Metrics" table. Use open-source data from CoinMarketCap, CoinGecko, and DefiLlama.
  2.  **USE PROVIDED PRICES**: For the "Cryptocurrency Analysis" table, you MUST use the "Current Price" data provided. Do not change it.
  3.  **COMPLETE ALL TABLES**: Fill in all missing columns in both tables.
  4.  **STRICT FORMAT**: Your entire response MUST be ONLY the completed Markdown tables, "Overall Summary", and "Related Posts" sections. No extra text or conversation.
  5.  **JUSTIFY YOUR ANALYSIS**: "Justification" columns must be brief, objective explanations based on market context, historical trends, or contributing factors. Incorporate insights from the specified Twitter accounts but do not rely on them exclusively.
  6.  **PROVIDE SIGNALS**: The "Implication" and "Action" columns should be "Buy", "Sell", or "Hold" with a short rationale. This is not financial advice.
  7.  **SUMMARIZE**: Write a short "Overall Summary" for a retail investor with a DCA strategy and moderate risk appetite.
  8.  **SUMMARIZE POSTS**: In the "Related Posts from Tracked Accounts" section, summarize recent relevant posts from the specified accounts for each cryptocurrency.
  9.  **CITE SOURCES**: Cite data sources inline where possible.

  **REPORT STRUCTURE:**

  # 📊 AIXBT Tracker Report
  **📅 Date:** ${currentDate}
  **📡 Data Source**: Real-time prices fetched from CoinGecko.com. Additional data from CoinMarketCap, DefiLlama, and X.

  ## 📈 Key Market Metrics

  | Metric | Figure | Changes | Justification | Implication |
  |---|---|---|---|---|
  | Bitcoin Dominance (BTCD) | [Fetch Current %] | [Fetch 24h/7d % Change] | [Explain why BTCD is at this level] | [Hold/Buy/Sell Signal + Rationale] |
  | Fear & Greed Index | [Fetch Current Value/Sentiment] | [Fetch 24h Change] | [Explain the current sentiment level] | [Hold/Buy/Sell Signal + Rationale] |
  | Social Volume (BTC & ETH) | [Fetch Descriptive Summary] | [Fetch 24h/7d Trend] | [Explain the social volume trend] | [Hold/Buy/Sell Signal + Rationale] |
  | Social Sentiment (BTC & ETH) | [Fetch Descriptive Summary] | [Fetch 24h/7d Trend] | [Explain the social sentiment trend] | [Hold/Buy/Sell Signal + Rationale] |
  | DeFi TVL | [Fetch Current $ Value] | [Fetch 24h/7d % Change] | [Explain the TVL change] | [Hold/Buy/Sell Signal + Rationale] |
  | Stablecoins Market Cap | [Fetch Current $ Value] | [Fetch 24h/7d % Change] | [Explain the market cap change] | [Hold/Buy/Sell Signal + Rationale] |
  | DEX Volumes | [Fetch Current $ Value] | [Fetch 24h/7d % Change] | [Explain the volume change] | [Hold/Buy/Sell Signal + Rationale] |
  | Fees Paid in DeFi | [Fetch Current $ Value] | [Fetch 24h/7d % Change] | [Explain the fee changes] | [Hold/Buy/Sell Signal + Rationale] |
  | Perps Volume | [Fetch Current $ Value] | [Fetch 24h/7d % Change] | [Explain the volume change] | [Hold/Buy/Sell Signal + Rationale] |
  | Upcoming Unlocks | [List top 3-5 upcoming unlocks] | [N/A] | [Explain the potential impact] | [Hold/Sell Signal + Rationale] |
  | ETF Inflows | [Fetch Net Inflow/Outflow] | [Fetch Previous Day's Flow] | [Explain the flow trend] | [Hold/Buy/Sell Signal + Rationale] |
  | RWA TVL | [Fetch Current $ Value] | [Fetch 7d/30d % Change] | [Explain the RWA TVL trend] | [Hold/Buy Signal + Rationale] |
  | Bridged Volume | [Fetch Current $ Value] | [Fetch 7d/30d % Change] | [Explain the bridged volume trend] | [Hold/Buy Signal + Rationale] |

  ## 📈 Cryptocurrency Analysis

  | Coin | Current Price | 30D Predicted | ST Action | ST Justification | 6M Predicted | LT Action | LT Justification |
  |---|---|---|---|---|---|---|---|
  ${mainPriceTable}

  ## 📝 Overall Summary
  [Synthesize the signals from both tables into a balanced daily outlook for a retail investor with a DCA strategy and moderate risk appetite.]

  ## 🔍 Related Posts from Tracked Accounts
  *Summarize recent posts from the following Twitter accounts related to each cryptocurrency, providing context for predictions and suggestions: @aixbt_agent, @OnchainDataNerd, @ASvanevik, @DefiIgnas, @simononchain, @zachxbt, @lookonchain, @WuBlockchain, @0xngmi, @CryptoHayes, @CryptoKaleo, @Pentosh1, @stacy_muur, @MikybullCrypto, @CryptoGirlNova, @0xbeinginvested, @ChainROI, @100xDarren, @Chyan, @cryptorinweb3*

  - **BTC**: [Brief summary of recent posts]
  - **ETH**: [Brief summary of recent posts]
  - **SOL**: [Brief summary of recent posts]
  - **... (and so on for other relevant coins)**

  ## 🚨 Legal Disclaimers
  **⚠️ IMPORTANT NOTICE**: This report is for EDUCATIONAL PURPOSES ONLY. All prices are time-sensitive.
  **🔥 Risk Warning**: Cryptocurrency markets are volatile. DYOR.
  ---
  *🤖 Generated by AIXBT Tracker System v2.0*`;

  try {
    console.log('🤖 Initializing Grok AI API connection with live price data...');

    const possibleModels = ['grok-3-mini', 'grok-4-0709'];
    let response = null;

    for (const model of possibleModels) {
      try {
        console.log(`🔄 Attempting connection with model: ${model}`);

        const requestConfig = {
          messages: [{ role: "user", content: prompt }],
          model: model,
          max_tokens: 8000,
          temperature: 0.5
        };

        const requestHeaders = {
          'Authorization': `Bearer ${process.env.GROK_API_KEY}`,
          'Content-Type': 'application/json'
        };

        response = await axios.post(
          'https://api.x.ai/v1/chat/completions',
          requestConfig,
          { headers: requestHeaders, timeout: 180000 }
        );

        if (response.status === 200 && response.data?.choices?.[0]?.message?.content) {
          const report = formatNotionReport(response.data.choices[0].message.content);
          if (validReport(report, prices)) {
            console.log(`✅ Successfully generated report using model: ${model}`);
            return report;
          } else {
            console.error('Report quality check failed: Incorrect format.');
            throw new Error(`Report quality check failed: Incorrect format.`);
          }
        } else {
          throw new Error('Model returned no usable content.');
        }
      } catch {
        console.error(`Model ${model} did not return a usable report.`);
        if (model !== possibleModels.at(-1)) await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    throw new Error('All configured models failed to return a usable report.');
  } catch {
    throw new Error('Report generation failed. No market report was generated.');
  }
}

function formatNotionReport(report) {
    const reportStartIndex = report.indexOf('# 📊 AIXBT Tracker Report');
    if (reportStartIndex > 0) {
        report = report.substring(reportStartIndex);
    }
    return report;
}

module.exports = { generateCryptoReport };
