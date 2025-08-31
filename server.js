/*
  Multi-ETF Tracker Express server that:
  - Scrapes Google Sheets for actively managed ETFs (ULTY, SHLD)
  - Fetches standard ETF holdings for others (AIQ, ARKG, ARKX, BBH, BOTZ, CHPY, CIBR, DRGN, ESPO, INDA, ITA, KWEB, LFGY, NLR, PAVE, QQQ, SCHD, SMH, URA, XLE, XLI)
  - Provides /api/holdings/:etf and /api/quotes
  - Serves static frontend from /public
*/
const path = require('path');
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const cheerio = require('cheerio');
const fs = require('fs').promises;

// Optional firecrawl import
let FirecrawlApp = null;
try {
  const firecrawlModule = require('@mendable/firecrawl-js');
  FirecrawlApp = firecrawlModule.FirecrawlApp || firecrawlModule.default || firecrawlModule;
} catch (error) {
  console.log('Firecrawl not available, using fallback logo sources only');
}

// ETF Configuration
const ETF_CONFIG = {
  AIQ: {
    name: 'Global X AI & Technology',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/aiq/holdings/'
  },
  ARKG: {
    name: 'ARK Genomic Revolution',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/arkg/holdings/'
  },
  ARKX: {
    name: 'ARK Space Exploration',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/arkx/holdings/'
  },
  BBH: {
    name: 'VanEck Biotech',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/bbh/holdings/'
  },
  BOTZ: {
    name: 'Global X Robotics & AI',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/botz/holdings/'
  },
  CHPY: {
    name: 'YieldMax CHPY',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/chpy/holdings/'
  },
  CIBR: {
    name: 'First Trust Nasdaq Cybersecurity',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/cibr/holdings/'
  },
  DRGN: {
    name: 'Roundhill Cloud Dragons',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/drgn/holdings/'
  },
  ESPO: {
    name: 'VanEck Video Gaming and eSports',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/espo/holdings/'
  },
  INDA: {
    name: 'iShares MSCI India',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/inda/holdings/'
  },
  ITA: {
    name: 'iShares Aerospace & Defense',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/ita/holdings/'
  },
  KWEB: {
    name: 'KraneShares CSI China Internet',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/kweb/holdings/'
  },
  LFGY: {
    name: 'YieldMax LFGY',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/lfgy/holdings/'
  },
  NLR: {
    name: 'VanEck Nuclear Energy',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/nlr/holdings/'
  },
  PAVE: {
    name: 'Global X Infrastructure Development',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/pave/holdings/'
  },
  QQQ: {
    name: 'Invesco QQQ',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/qqq/holdings/'
  },
  SCHD: {
    name: 'Schwab US Dividend Equity',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/schd/holdings/'
  },
  SHLD: {
    name: 'YieldMax SHLD',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/shld/holdings/'
  },
  SMH: {
    name: 'VanEck Semiconductor',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/smh/holdings/'
  },
  ULTY: {
    name: 'YieldMax ULTY',
    type: 'sheet',
    url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSaUSfCeQqbtbu1T4B6e44gpFe21E-JApiYY4rfldUp5oa52diQw13b3agG1zbTa5OvumwVFiYYZ5AV/pubhtml?gid=0&single=true',
    stockanalysis: 'https://stockanalysis.com/etf/ulty/holdings/'
  },
  URA: {
    name: 'Global X Uranium',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/ura/holdings/'
  },
  XLE: {
    name: 'SPDR Energy Select Sector',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/xle/holdings/'
  },
  XLI: {
    name: 'SPDR Industrial Select Sector',
    type: 'stockanalysis',
    url: 'https://stockanalysis.com/etf/xli/holdings/'
  }
};

const SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSaUSfCeQqbtbu1T4B6e44gpFe21E-JApiYY4rfldUp5oa52diQw13b3agG1zbTa5OvumwVFiYYZ5AV/pubhtml?gid=0&single=true';

const app = express();
app.use(cors());
app.use(express.json());

// Simple in-memory cache - now per ETF
let etfCaches = {};
const HOLDINGS_TTL_MS = 60 * 1000; // 1 minute

// Logo cache and firecrawl setup
const logoCache = new Map();
const LOGO_CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days
const LOGOS_DIR = path.join(__dirname, 'public', 'logos');

// Initialize firecrawl (you may need to set FIRECRAWL_API_KEY environment variable)
let firecrawl = null;
if (FirecrawlApp) {
  try {
    firecrawl = new FirecrawlApp({
      apiKey: process.env.FIRECRAWL_API_KEY || 'fc-your-api-key-here'
    });
  } catch (error) {
    console.log('Failed to initialize Firecrawl:', error.message);
  }
}

function getEtfCache(etf) {
  if (!etfCaches[etf]) {
    etfCaches[etf] = { data: [], fetchedAt: 0 };
  }
  return etfCaches[etf];
}

// Mock standard ETF holdings - replace with real API calls
async function fetchStandardEtfHoldings(etfSymbol) {
  // TODO: Replace with real ETF holdings API (e.g., from Financial Modeling Prep, Alpha Vantage, etc.)
  const mockHoldings = {
    QQQ: [
      { ticker: 'AAPL', dailyChange: -0.5, marketValue: 50000000, weight: 12.5 },
      { ticker: 'MSFT', dailyChange: 1.2, marketValue: 45000000, weight: 11.2 },
      { ticker: 'NVDA', dailyChange: 2.8, marketValue: 40000000, weight: 10.0 },
      { ticker: 'GOOGL', dailyChange: -1.1, marketValue: 35000000, weight: 8.7 },
      { ticker: 'AMZN', dailyChange: 0.8, marketValue: 30000000, weight: 7.5 }
    ],
    NLR: [
      { ticker: 'CCJ', dailyChange: 1.5, marketValue: 15000000, weight: 8.2 },
      { ticker: 'UEC', dailyChange: -2.1, marketValue: 12000000, weight: 6.5 },
      { ticker: 'DNN', dailyChange: 3.2, marketValue: 10000000, weight: 5.4 }
    ],
    ITA: [
      { ticker: 'BA', dailyChange: -1.8, marketValue: 25000000, weight: 12.1 },
      { ticker: 'RTX', dailyChange: 0.9, marketValue: 20000000, weight: 9.7 },
      { ticker: 'LMT', dailyChange: 1.1, marketValue: 18000000, weight: 8.7 }
    ],
    DRGN: [
      { ticker: 'CRM', name: 'Salesforce Inc', dailyChange: 2.1, marketValue: 8000000, weight: 4.2 },
      { ticker: 'SNOW', name: 'Snowflake Inc', dailyChange: -3.1, marketValue: 7000000, weight: 3.7 },
      { ticker: 'PLTR', name: 'Palantir Technologies', dailyChange: 1.5, marketValue: 6500000, weight: 3.4 },
      { ticker: 'NET', name: 'Cloudflare Inc', dailyChange: -1.2, marketValue: 6000000, weight: 3.1 }
    ],
    KWEB: [
      { ticker: 'BABA', name: 'Alibaba Group', dailyChange: -0.8, marketValue: 12000000, weight: 15.2 },
      { ticker: 'JD', name: 'JD.com Inc', dailyChange: 1.9, marketValue: 8000000, weight: 10.1 },
      { ticker: 'PDD', name: 'PDD Holdings', dailyChange: 2.3, marketValue: 7500000, weight: 9.5 },
      { ticker: 'TCEHY', name: 'Tencent Holdings', dailyChange: -0.5, marketValue: 7000000, weight: 8.8 }
    ],
    SHLD: [
      { ticker: 'TSLA', name: 'Tesla Inc', dailyChange: -1.5, marketValue: 15000000, weight: 12.5 },
      { ticker: 'NVDA', name: 'NVIDIA Corporation', dailyChange: 3.2, marketValue: 12000000, weight: 10.0 },
      { ticker: 'AMD', name: 'Advanced Micro Devices', dailyChange: -2.1, marketValue: 10000000, weight: 8.3 },
      { ticker: 'INTC', name: 'Intel Corporation', dailyChange: 1.8, marketValue: 8000000, weight: 6.7 }
    ]
  };
  return mockHoldings[etfSymbol] || [];
}

// Logo fetching functions
function isInternationalStock(ticker) {
  // Check if ticker contains international market prefixes
  const internationalPatterns = [
    /^HKG:/,    // Hong Kong
    /^SHA:/,    // Shanghai
    /^SHE:/,    // Shenzhen
    /^TSX:/,    // Toronto
    /^TSXV:/,   // TSX Venture
    /^LON:/,    // London
    /^ETR:/,    // XETRA (German)
    /^EPA:/,    // Euronext Paris
    /^BIT:/,    // Borsa Italiana
    /^STO:/,    // Stockholm
    /^HEL:/,    // Helsinki
    /^ASX:/,    // Australian Securities Exchange
    /^KRX:/,    // Korea Exchange
    /^TLV:/,    // Tel Aviv
    /^PRA:/,    // Prague
    /\.HK$/,    // Hong Kong suffix
    /\.L$/,     // London suffix
    /\d+\.HK$/  // Hong Kong numeric format
  ];
  
  return internationalPatterns.some(pattern => pattern.test(ticker));
}

async function ensureLogosDir() {
  try {
    await fs.access(LOGOS_DIR);
  } catch {
    await fs.mkdir(LOGOS_DIR, { recursive: true });
  }
}

async function findCompanyDomain(companyName) {
  try {
    // Common domain patterns for international companies
    const cleanName = companyName.toLowerCase()
      .replace(/inc\.?|corp\.?|ltd\.?|llc\.?|company|group|corporation|limited|co\.?/gi, '')
      .replace(/[^a-z0-9]/g, '')
      .trim();
    
    if (cleanName.length < 3) return null;
    
    // Try common domain patterns
    const domainPatterns = [
      `${cleanName}.com`,
      `${cleanName}.cn`,
      `${cleanName}.hk`,
      `${cleanName}.com.cn`,
      `${cleanName}.co.jp`,
      `www.${cleanName}.com`
    ];
    
    for (const domain of domainPatterns) {
      try {
        const response = await fetch(`https://${domain}`, { 
          method: 'HEAD', 
          timeout: 3000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        });
        if (response.ok) {
          return domain;
        }
      } catch (error) {
        continue;
      }
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

async function getCompanyLogoUrl(ticker, companyName = null) {
  try {
    console.log(`Fetching logo for ${ticker}${companyName ? ` (${companyName})` : ''}...`);
    
    // Clean up ticker for better matching
    const cleanTicker = ticker.replace(/[:.]/g, '').toUpperCase();
    
    // Skip only truly invalid tickers
    if (ticker.includes('N/A') || ticker.trim() === '' || !ticker) {
      console.log(`Skipping invalid ticker: ${ticker}`);
      return null;
    }
    // For international stocks, try enhanced search methods
    if (isInternationalStock(ticker) && companyName) {
      console.log(`Using enhanced search for international stock: ${companyName}`);
      
      // Method 1: Try multiple logo services with company name variations
      const companyVariations = [
        companyName.toLowerCase().replace(/[^a-z0-9]/g, ''),
        companyName.toLowerCase().replace(/inc\.?|corp\.?|ltd\.?|llc\.?|company|group|corporation|limited|co\.?/gi, '').replace(/[^a-z0-9]/g, ''),
        companyName.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '')
      ];
      
      for (const variation of companyVariations) {
        if (variation.length > 2) {
          const logoSources = [
            `https://logo.clearbit.com/${variation}.com`,
            `https://logo.clearbit.com/${variation}.cn`,
            `https://logo.clearbit.com/${variation}.hk`,
            `https://logo.clearbit.com/${variation}.com.cn`,
            `https://logo.clearbit.com/${variation}.co.jp`,
            `https://companieslogo.com/img/orig/${variation}.png`,
            `https://companieslogo.com/img/orig/${variation}-logo.png`
          ];
          
          for (const logoUrl of logoSources) {
            try {
              const response = await fetch(logoUrl, { method: 'HEAD', timeout: 3000 });
              if (response.ok) {
                console.log(`Found logo via company variation for ${ticker}: ${logoUrl}`);
                return logoUrl;
              }
            } catch (error) {
              continue;
            }
          }
        }
      }
      
      // Method 2: Try Yahoo Finance international
      const yahooSearchUrls = [
        `https://s.yimg.com/cv/apiv2/social/images/yahoo_default_logo.png`, // fallback
        `https://logo.clearbit.com/${cleanTicker.toLowerCase()}.com`
      ];
      
      // Method 3: Search using alternative APIs
      try {
        // Use a simple web search approach to find logos
        const searchQuery = encodeURIComponent(`${companyName} logo PNG`);
        const googleImageUrl = `https://www.google.com/search?q=${searchQuery}&tbm=isch`;
        
        // Try Wikipedia/Wikimedia logos
        const wikiCompanyName = companyName.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_');
        const wikiLogoUrls = [
          `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${wikiCompanyName}_logo.svg/200px-${wikiCompanyName}_logo.svg.png`,
          `https://upload.wikimedia.org/wikipedia/en/thumb/a/ab/${wikiCompanyName}_logo.svg/200px-${wikiCompanyName}_logo.svg.png`,
          `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${wikiCompanyName}.svg/200px-${wikiCompanyName}.svg.png`
        ];
        
        for (const wikiUrl of wikiLogoUrls) {
          try {
            const response = await fetch(wikiUrl, { method: 'HEAD', timeout: 3000 });
            if (response.ok) {
              console.log(`Found Wikipedia logo for ${ticker}: ${wikiUrl}`);
              return wikiUrl;
            }
          } catch (error) {
            continue;
          }
        }
        
      } catch (searchError) {
        console.log(`Enhanced search failed for ${ticker}: ${searchError.message}`);
      }
    }
    
    // Try direct logo APIs first (most reliable for US stocks)
    const directLogoSources = [
      `https://financialmodelingprep.com/image-stock/${cleanTicker}.png`,
      `https://logo.clearbit.com/${cleanTicker.toLowerCase()}.com`,
      `https://assets.stockanalysis.com/logos/${cleanTicker.toLowerCase()}.svg`,
      `https://eodhistoricaldata.com/img/logos/US/${cleanTicker}.png`
    ];
    
    // Try each direct source
    for (const logoUrl of directLogoSources) {
      try {
        const response = await fetch(logoUrl, { method: 'HEAD' });
        if (response.ok) {
          console.log(`Found logo for ${ticker}: ${logoUrl}`);
          return logoUrl;
        }
      } catch (error) {
        // Continue to next source
        continue;
      }
    }
    
    // Enhanced Firecrawl search for international companies
    if (companyName && firecrawl && process.env.FIRECRAWL_API_KEY && process.env.FIRECRAWL_API_KEY !== 'fc-your-api-key-here') {
      try {
        // More targeted search queries for international companies
        const searchQueries = [
          `"${companyName}" logo filetype:png OR filetype:svg`,
          `"${companyName}" company logo site:wikipedia.org OR site:wikimedia.org`,
          `"${companyName}" stock logo site:finance.yahoo.com OR site:bloomberg.com`,
          `${ticker} "${companyName}" logo`
        ];
        
        for (const searchQuery of searchQueries) {
          console.log(`Searching with Firecrawl: ${searchQuery}`);
          
          const searchResults = await firecrawl.search({
            query: searchQuery,
            limit: 3,
            scrapeOptions: {
              formats: ['html'],
              onlyMainContent: true
            }
          });

          if (searchResults && searchResults.web && searchResults.web.length > 0) {
            for (const result of searchResults.web) {
              if (result.html) {
                const $ = cheerio.load(result.html);
                
                const logoSelectors = [
                  `img[alt*="${companyName}"]`,
                  `img[title*="${companyName}"]`,
                  `img[src*="logo"]`,
                  `img[alt*="${ticker}"]`,
                  `img[src*="${ticker.toLowerCase()}"]`,
                  'img[class*="logo"]',
                  'img[class*="symbol"]',
                  'img[class*="company"]',
                  'img[data-symbol="' + ticker + '"]',
                  '.logo img',
                  '.company-logo img'
                ];
                
                for (const selector of logoSelectors) {
                  const logoElement = $(selector).first();
                  if (logoElement.length > 0) {
                    let logoUrl = logoElement.attr('src');
                    if (logoUrl && (logoUrl.includes('http') || logoUrl.startsWith('//'))) {
                      logoUrl = logoUrl.startsWith('//') ? 'https:' + logoUrl : logoUrl;
                      
                      // Validate the logo URL
                      try {
                        const testResponse = await fetch(logoUrl, { method: 'HEAD', timeout: 5000 });
                        if (testResponse.ok) {
                          console.log(`Found logo via Firecrawl for ${ticker}: ${logoUrl}`);
                          return logoUrl;
                        }
                      } catch (testError) {
                        continue;
                      }
                    }
                  }
                }
              }
            }
          }
        }
      } catch (firecrawlError) {
        console.log(`Enhanced Firecrawl search failed for ${ticker}: ${firecrawlError.message}`);
      }
    }
    
    // Alternative logo search methods when Firecrawl is not available
    if (companyName && (!firecrawl || !process.env.FIRECRAWL_API_KEY || process.env.FIRECRAWL_API_KEY === 'fc-your-api-key-here')) {
      console.log(`Using alternative search methods for ${companyName}`);
      
      try {
        // Method 1: Try to scrape Yahoo Finance directly
        const yahooSearchUrl = `https://finance.yahoo.com/quote/${cleanTicker}`;
        try {
          const yahooResponse = await fetch(yahooSearchUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            },
            timeout: 5000
          });
          
          if (yahooResponse.ok) {
            const yahooHtml = await yahooResponse.text();
            const $ = cheerio.load(yahooHtml);
            
            // Look for company logo in Yahoo Finance
            const logoSelectors = [
              'img[alt*="logo"]',
              'img[src*="logo"]',
              '.company-logo img',
              '[data-testid="quote-header"] img'
            ];
            
            for (const selector of logoSelectors) {
              const logoImg = $(selector).first();
              if (logoImg.length > 0) {
                let logoSrc = logoImg.attr('src');
                if (logoSrc && logoSrc.includes('http')) {
                  console.log(`Found Yahoo Finance logo for ${ticker}: ${logoSrc}`);
                  return logoSrc;
                }
              }
            }
          }
        } catch (yahooError) {
          console.log(`Yahoo Finance search failed for ${ticker}`);
        }
        
        // Method 2: Try generic logo databases
        const genericLogoSources = [
          `https://logo.clearbit.com/${encodeURIComponent(companyName.toLowerCase().replace(/[^a-z0-9]/g, ''))}.com`,
          `https://companieslogo.com/img/orig/${encodeURIComponent(companyName.toLowerCase().replace(/[^a-z0-9]/g, ''))}.png`,
          `https://img.logo.dev/${encodeURIComponent(companyName.toLowerCase().replace(/[^a-z0-9]/g, ''))}.com?token=pk_X-1ZO13GSgeOoUrIuJ6GMQ`
        ];
        
        for (const logoUrl of genericLogoSources) {
          try {
            const response = await fetch(logoUrl, { method: 'HEAD', timeout: 3000 });
            if (response.ok && response.headers.get('content-type')?.includes('image')) {
              console.log(`Found generic logo for ${ticker}: ${logoUrl}`);
              return logoUrl;
            }
          } catch (error) {
            continue;
          }
        }
        
        // Method 3: Try to find logo using company website domain
        const domain = await findCompanyDomain(companyName);
        if (domain) {
          const domainLogoSources = [
            `https://logo.clearbit.com/${domain}`,
            `https://img.logo.dev/${domain}?token=pk_X-1ZO13GSgeOoUrIuJ6GMQ`,
            `https://${domain}/favicon.ico`,
            `https://${domain}/logo.png`,
            `https://${domain}/assets/logo.png`
          ];
          
          for (const logoUrl of domainLogoSources) {
            try {
              const response = await fetch(logoUrl, { method: 'HEAD', timeout: 3000 });
              if (response.ok && response.headers.get('content-type')?.includes('image')) {
                console.log(`Found domain-based logo for ${ticker}: ${logoUrl}`);
                return logoUrl;
              }
            } catch (error) {
              continue;
            }
          }
        }
        
      } catch (altSearchError) {
        console.log(`Alternative search methods failed for ${ticker}: ${altSearchError.message}`);
      }
    }
    
    // Final fallback
    console.log(`Using fallback logo for ${ticker}`);
    return directLogoSources[0]; // Use Financial Modeling Prep as final fallback
    
  } catch (error) {
    console.error(`Error fetching logo for ${ticker}:`, error.message);
    return `https://financialmodelingprep.com/image-stock/${ticker}.png`;
  }
}

async function downloadAndCacheLogo(ticker, logoUrl, companyName = null) {
  try {
    await ensureLogosDir();
    
    const response = await fetch(logoUrl);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ext = logoUrl.includes('.svg') ? '.svg' : '.png';
    const filename = `${ticker.toLowerCase().replace(/[:.]/g, '_')}${ext}`;
    const filePath = path.join(LOGOS_DIR, filename);
    
    await fs.writeFile(filePath, buffer);
    console.log(`Cached logo for ${ticker} at ${filePath}`);
    
    return `/logos/${filename}`;
  } catch (error) {
    console.error(`Error downloading logo for ${ticker}:`, error.message);
    return null;
  }
}

async function getOrFetchLogo(ticker, companyName = null) {
  // Clean up ticker
  const cleanTicker = ticker.replace(/[:.]/g, '_');
  
  // Check if we have a cached logo file
  const extensions = ['.png', '.svg', '.jpg', '.jpeg'];
  for (const ext of extensions) {
    const filename = `${cleanTicker.toLowerCase()}${ext}`;
    const filePath = path.join(LOGOS_DIR, filename);
    try {
      await fs.access(filePath);
      // File exists, return the URL
      logoCache.set(ticker, { url: `/logos/${filename}`, fetchedAt: Date.now() });
      return `/logos/${filename}`;
    } catch {
      // File doesn't exist, continue
    }
  }
  
  // Check in-memory cache
  const cached = logoCache.get(ticker);
  if (cached && (Date.now() - cached.fetchedAt) < LOGO_CACHE_TTL) {
    return cached.url; // This could be null for failed attempts, which is correct
  }
  
  // Fetch new logo
  try {
    const logoUrl = await getCompanyLogoUrl(ticker, companyName);
    if (!logoUrl) {
      // Cache the failure to avoid repeated attempts
      logoCache.set(ticker, { url: null, fetchedAt: Date.now() });
      return null;
    }
    
    const localPath = await downloadAndCacheLogo(ticker, logoUrl, companyName);
    
    if (localPath) {
      logoCache.set(ticker, { url: localPath, fetchedAt: Date.now() });
      return localPath;
    } else {
      // Cache the failure to avoid repeated attempts
      logoCache.set(ticker, { url: null, fetchedAt: Date.now() });
      return null;
    }
  } catch (error) {
    console.error(`Failed to fetch logo for ${ticker}:`, error.message);
    // Cache the failure to avoid repeated attempts
    logoCache.set(ticker, { url: null, fetchedAt: Date.now() });
  }
  
  // Return null if we couldn't get a logo
  return null;
}

// Scrape stockanalysis.com ETF holdings page
async function scrapeStockAnalysis(url, etfSymbol) {
  console.log(`Scraping ${url} for ETF: ${etfSymbol}`);
  try {
    const res = await fetch(url, { 
      headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      } 
    });
    const html = await res.text();
    const $ = cheerio.load(html);
    
    const holdings = [];
    
    // Look for the holdings table - stockanalysis.com uses consistent structure
    $('table').each((_, table) => {
      const $table = $(table);
      const headers = [];
      
      // Get headers
      $table.find('thead tr th, thead tr td').each((_, th) => {
        headers.push($(th).text().trim().toLowerCase());
      });
      
      // Check if this looks like a holdings table
      const hasSymbol = headers.some(h => h.includes('symbol') || h.includes('ticker'));
      const hasWeight = headers.some(h => h.includes('weight') || h.includes('%'));
      
      if (hasSymbol && hasWeight) {
        $table.find('tbody tr').each((_, tr) => {
          const cells = [];
          $(tr).find('td').each((_, td) => {
            cells.push($(td).text().trim());
          });
          
          if (cells.length >= 2) {
            const holding = {};
            
            // Map cells to data based on headers
            headers.forEach((header, i) => {
              if (cells[i]) {
                if (header.includes('symbol') || header.includes('ticker')) {
                  holding.ticker = cells[i].toUpperCase();
                } else if (header.includes('company') || header.includes('name')) {
                  holding.name = cells[i];
                } else if (header.includes('weight') || header.includes('%')) {
                  holding.weight = parseFloat(cells[i].replace('%', '')) || 0;
                } else if (header.includes('shares') || header.includes('market value')) {
                  holding.marketValue = parseFloat(cells[i].replace(/[$,]/g, '')) || 0;
                }
              }
            });
            
            if (holding.ticker && holding.ticker !== 'TOTAL') {
              // Add a mock daily change for now - replace with real data later
              holding.dailyChange = (Math.random() * 4 - 2); // -2% to +2%
              
              // If no market value, estimate from weight
              if (!holding.marketValue && holding.weight) {
                holding.marketValue = holding.weight * 1000000; // rough estimate
              }
              
              // For KWEB, DRGN, and SHLD, ensure we keep the company name if available
              if ((etfSymbol === 'KWEB' || etfSymbol === 'DRGN' || etfSymbol === 'SHLD') && !holding.name && cells[1]) {
                holding.name = cells[1]; // Fallback to second column as company name
              }
              
              holdings.push(holding);
            }
          }
        });
      }
    });
    
    return holdings;
  } catch (e) {
    console.error(`Error scraping stockanalysis for ${url}:`, e.message);
    return [];
  }
}

// Fallback sample holdings (from example)
const SAMPLE_HOLDINGS = [
  { ticker: 'UPST', dailyChange: -0.87, marketValue: 177501150, weight: 5.6 },
  { ticker: 'AFRM', dailyChange: 12.01, marketValue: 170932354, weight: 5.4 },
  { ticker: 'IONQ', dailyChange: -1.99, marketValue: 167700000, weight: 5.3 },
  { ticker: 'OKLO', dailyChange: -5.47, marketValue: 162987570, weight: 5.2 },
  { ticker: 'ASTS', dailyChange: -1.43, marketValue: 159800100, weight: 5.1 },
  { ticker: 'HOOD', dailyChange: -0.28, marketValue: 157345677, weight: 5.0 },
  { ticker: 'COIN', dailyChange: -1.52, marketValue: 149000000, weight: 4.8 },
  { ticker: 'RDDT', dailyChange: -1.69, marketValue: 130500120, weight: 4.5 },
  { ticker: 'RKLB', dailyChange: -1.50, marketValue: 128900000, weight: 4.1 },
  { ticker: 'PLTR', dailyChange: -1.40, marketValue: 125300000, weight: 4.0 },
  { ticker: 'SMCI', dailyChange: -4.72, marketValue: 120100000, weight: 3.8 },
  { ticker: 'SMR', dailyChange: -5.86, marketValue: 115600000, weight: 3.5 },
  { ticker: 'TSLA', dailyChange: -2.80, marketValue: 110450000, weight: 3.2 },
  { ticker: 'U', dailyChange: -2.79, marketValue: 105980000, weight: 3.0 },
  { ticker: 'APP', dailyChange: -1.12, marketValue: 101200000, weight: 2.8 },
  { ticker: 'RGTI', dailyChange: -2.11, marketValue: 98700000, weight: 2.5 },
  { ticker: 'CRDO', dailyChange: -6.39, marketValue: 95400000, weight: 2.2 },
  { ticker: 'NBIS', dailyChange: -5.76, marketValue: 90300000, weight: 2.0 },
  { ticker: 'BULL', dailyChange: -5.28, marketValue: 85000000, weight: 1.8 },
  { ticker: 'CRWV', dailyChange: -4.15, marketValue: 81500000, weight: 1.5 },
  { ticker: 'BMNR', dailyChange: -1.80, marketValue: 78900000, weight: 1.2 },
  { ticker: 'MRVL', dailyChange: -16.09, marketValue: 75200000, weight: 1.0 },
  { ticker: 'GLXY', dailyChange: -4.98, marketValue: 71000000, weight: 0.8 }
];

function getMarketSession(now = new Date()) {
  // Determine US/Eastern time and simple market session
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour12: false,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
  const parts = fmt.formatToParts(now).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  const weekday = parts.weekday; // Mon, Tue, ...
  const [hh, mm] = [parseInt(parts.hour, 10), parseInt(parts.minute, 10)];
  const minutes = hh * 60 + mm;

  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  if (isWeekend) return { status: 'closed' };

  // Pre-market: 04:00-09:30, Regular: 09:30-16:00, After-hours: 16:00-20:00 (ET)
  if (minutes < 4 * 60) return { status: 'closed' };
  if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) return { status: 'premarket' };
  if (minutes >= 9 * 60 + 30 && minutes < 16 * 60) return { status: 'open' };
  if (minutes >= 16 * 60 && minutes < 20 * 60) return { status: 'afterhours' };
  return { status: 'closed' };
}

function normalizeHeader(h) {
  return String(h || '')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNumberSafe(s) {
  if (s === null || s === undefined) return 0;
  const n = parseFloat(String(s).replace(/[$,% ,]/g, ''));
  return isNaN(n) ? 0 : n;
}

function parsePercentSafe(s) {
  if (s === null || s === undefined) return 0;
  const n = parseFloat(String(s).replace(/[% ,]/g, ''));
  return isNaN(n) ? 0 : n;
}

function detectTableType(headersText) {
  const h = headersText.toLowerCase();
  const has = (x) => h.includes(x);
  // Heuristics
  if ((has('underlying') || has('ticker')) && (has('market value') || has('weight')) && (has('daily') || has('% chg'))) {
    return 'coreHoldings';
  }
  if ((has('ticker') || has('symbol')) && (has('position change') || has('prior shares') || has('current shares'))) {
    return 'totalHoldings';
  }
  if ((has('stock transactions') || has('premium gained') || has('option'))) {
    return 'intradayTransactions';
  }
  if (has('aum') || has('nav') || has('flows') || has('facts')) {
    return 'dailyFacts';
  }
  return 'unknown';
}

async function scrapeSheetAll(sheetUrl) {
  if (!sheetUrl) {
    console.log('No sheet URL provided');
    return { coreHoldings: [], totalHoldings: [], intradayTransactions: [], dailyFacts: [] };
  }
  try {
    const res = await fetch(sheetUrl, { headers: { 'User-Agent': 'ETF-Tracker/1.0' } });
    const html = await res.text();
    const $ = cheerio.load(html);
    const result = {
      coreHoldings: [],
      totalHoldings: [],
      intradayTransactions: [],
      dailyFacts: [],
    };

    $('table').each((_, table) => {
      const rows = [];
      const headers = [];
      $(table)
        .find('tr')
        .each((rIdx, tr) => {
          const cells = $(tr)
            .find('th,td')
            .toArray()
            .map((c) => normalizeHeader($(c).text()));
          if (cells.length === 0) return;
          if (rIdx === 0) headers.push(...cells);
          else rows.push(cells);
        });
      if (!headers.length || !rows.length) return;

      const type = detectTableType(headers.join(' | '));
      // Build objects keyed by headers
      const objects = rows.map((cells) => {
        const obj = {};
        for (let i = 0; i < cells.length; i++) {
          const key = headers[i] || `col_${i}`;
          obj[key] = cells[i];
        }
        return obj;
      });

      if (type === 'coreHoldings') {
        const simplified = objects
          .map((r) => {
            const ticker = (r['Underlying'] || r['Ticker'] || r['Symbol'] || '').toUpperCase().trim();
            if (!ticker || ticker === 'TOTAL' || ticker === 'SUBTOTAL') return null;
            const dailyChange = parsePercentSafe(r['Daily % Chg'] || r['Daily %chg'] || r['Daily %'] || r['Daily']);
            const marketValue = parseNumberSafe(r['Market Value'] || r['Market value'] || r['Mkt Value'] || r['MktValue']);
            const weight = parsePercentSafe(r['Weight'] || r['Wgt'] || r['% Weight']);
            return { ticker, dailyChange, marketValue, weight };
          })
          .filter(Boolean);
        const byTicker = new Map();
        for (const it of simplified) {
          const prev = byTicker.get(it.ticker);
          if (!prev || (it.marketValue || 0) > (prev.marketValue || 0)) byTicker.set(it.ticker, it);
        }
        result.coreHoldings = Array.from(byTicker.values());
      } else if (type === 'totalHoldings') {
        result.totalHoldings = objects;
      } else if (type === 'intradayTransactions') {
        result.intradayTransactions = objects;
      } else if (type === 'dailyFacts') {
        result.dailyFacts = objects;
      }
    });

    return result;
  } catch (e) {
    console.error('Error scraping holdings:', e.message);
  }
  return { coreHoldings: [], totalHoldings: [], intradayTransactions: [], dailyFacts: [] };
}

async function getHoldingsCached(etf = 'ULTY') {
  const config = ETF_CONFIG[etf];
  if (!config) {
    console.log(`Unknown ETF: ${etf}`);
    return [];
  }

  const cache = getEtfCache(etf);
  const now = Date.now();
  
  if (now - cache.fetchedAt < HOLDINGS_TTL_MS && cache.data.length) {
    return cache.data;
  }

  let data = [];
  
  if (config.type === 'sheet' && config.url) {
    const dataAll = await scrapeSheetAll(config.url);
    data = dataAll.coreHoldings;
  } else if (config.type === 'stockanalysis' && config.url) {
    data = await scrapeStockAnalysis(config.url, etf);
  } else if (config.type === 'standard') {
    data = await fetchStandardEtfHoldings(etf);
  }
  
  if (!Array.isArray(data) || data.length === 0) {
    // Fallback to ULTY sample data for demo
    data = SAMPLE_HOLDINGS;
  }
  
  cache.data = data;
  cache.fetchedAt = now;
  return data;
}

// ETF list endpoint
app.get('/api/etfs', (_req, res) => {
  const etfs = Object.keys(ETF_CONFIG).map(symbol => ({
    symbol,
    name: ETF_CONFIG[symbol].name,
    type: ETF_CONFIG[symbol].type
  }));
  res.json({ etfs });
});

// Holdings endpoint - now supports ETF parameter
app.get('/api/holdings/:etf?', async (req, res) => {
  const etf = (req.params.etf || 'ULTY').toUpperCase();
  const data = await getHoldingsCached(etf);
  const cache = getEtfCache(etf);
  res.json({ holdings: data, fetchedAt: cache.fetchedAt, etf });
});

// Legacy endpoint for backwards compatibility
app.get('/api/holdings', async (_req, res) => {
  const data = await getHoldingsCached('ULTY');
  const cache = getEtfCache('ULTY');
  res.json({ holdings: data, fetchedAt: cache.fetchedAt });
});

function getMarketSession(now = new Date()) {
  // Determine US/Eastern time and simple market session
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour12: false,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
  const parts = fmt.formatToParts(now).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  const weekday = parts.weekday; // Mon, Tue, ...
  const [hh, mm] = [parseInt(parts.hour, 10), parseInt(parts.minute, 10)];
  const minutes = hh * 60 + mm;

  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  if (isWeekend) return { status: 'closed' };

  // Pre-market: 04:00-09:30, Regular: 09:30-16:00, After-hours: 16:00-20:00 (ET)
  if (minutes < 4 * 60) return { status: 'closed' };
  if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) return { status: 'premarket' };
  if (minutes >= 9 * 60 + 30 && minutes < 16 * 60) return { status: 'open' };
  if (minutes >= 16 * 60 && minutes < 20 * 60) return { status: 'afterhours' };
  return { status: 'closed' };
}

// Logo endpoint
app.get('/api/logo/:ticker', async (req, res) => {
  try {
    const ticker = req.params.ticker.toUpperCase();
    const companyName = req.query.name; // Optional company name from query parameter
    const logoUrl = await getOrFetchLogo(ticker, companyName);
    
    if (logoUrl) {
      res.json({ ticker, logoUrl, success: true });
    } else {
      res.status(404).json({ ticker, error: 'Logo not found', success: false });
    }
  } catch (error) {
    console.error('Error in logo endpoint:', error);
    res.status(500).json({ error: 'Internal server error', success: false });
  }
});

// Bulk logos endpoint for initial cache warming
app.get('/api/logos/bulk', async (req, res) => {
  try {
    const tickers = req.query.tickers;
    if (!tickers) {
      return res.status(400).json({ error: 'Missing tickers parameter' });
    }
    
    const tickerList = tickers.split(',').map(t => t.trim().toUpperCase());
    const results = {};
    
    // Process logos in parallel (but limit concurrency)
    const batchSize = 3;
    for (let i = 0; i < tickerList.length; i += batchSize) {
      const batch = tickerList.slice(i, i + batchSize);
      const promises = batch.map(async (ticker) => {
        try {
          // Try to extract company name from holdings data if available
          let companyName = null;
          // We could enhance this by looking up company names from our holdings data
          
          const logoUrl = await getOrFetchLogo(ticker, companyName);
          return { ticker, logoUrl, success: !!logoUrl };
        } catch (error) {
          console.error(`Error fetching logo for ${ticker}:`, error);
          return { ticker, logoUrl: null, success: false };
        }
      });
      
      const batchResults = await Promise.all(promises);
      batchResults.forEach(result => {
        results[result.ticker] = result;
      });
    }
    
    res.json({ results, success: true });
  } catch (error) {
    console.error('Error in bulk logos endpoint:', error);
    res.status(500).json({ error: 'Internal server error', success: false });
  }
});

// ETF list endpoint
app.get('/api/etfs', (_req, res) => {
  const etfs = Object.keys(ETF_CONFIG).map(symbol => ({
    symbol,
    name: ETF_CONFIG[symbol].name,
    type: ETF_CONFIG[symbol].type
  }));
  res.json({ etfs });
});

// Holdings endpoint - now supports ETF parameter
app.get('/api/holdings/:etf?', async (req, res) => {
  const etf = (req.params.etf || 'ULTY').toUpperCase();
  const data = await getHoldingsCached(etf);
  const cache = getEtfCache(etf);
  res.json({ holdings: data, fetchedAt: cache.fetchedAt, etf });
});

// Legacy endpoint for backwards compatibility
app.get('/api/holdings', async (_req, res) => {
  const data = await getHoldingsCached('ULTY');
  const cache = getEtfCache('ULTY');
  res.json({ holdings: data, fetchedAt: cache.fetchedAt });
});

// Quotes endpoint: mock that provides session-aware price movement
app.post('/api/quotes', async (req, res) => {
  const { tickers } = req.body || {};
  if (!Array.isArray(tickers)) return res.status(400).json({ error: 'tickers array required' });

  const now = new Date();
  const session = getMarketSession(now);
  const quotes = {};
  for (const t of tickers) {
    let drift = 0;
    switch (session.status) {
      case 'premarket':
      case 'afterhours':
        drift = Math.random() * 0.2 - 0.1; // +/- 0.1%
        break;
      case 'open':
        drift = Math.random() * 0.6 - 0.3; // +/- 0.3%
        break;
      default:
        drift = 0; // closed
    }
    quotes[t] = { changePercent: drift };
  }
  res.json({ quotes, asOf: now.toISOString(), session: session.status });
});

// Serve cached logos
app.use('/logos', express.static(path.join(__dirname, 'cache')));

// Serve static frontend
app.use(express.static(path.join(__dirname, 'public')));

// Fallback to index.html
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
const INTERVAL_MS = parseInt(process.env.SCRAPE_INTERVAL_MS || '90000', 10);
setInterval(() => {
  // Refresh all cached ETFs
  Object.keys(etfCaches).forEach(async (etf) => {
    try {
      await getHoldingsCached(etf);
    } catch (e) {
      console.error(`Background refresh error for ${etf}:`, e.message);
    }
  });
}, INTERVAL_MS);
