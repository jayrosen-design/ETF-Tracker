# ETF Portfolio Analytics Dashboard

A professional financial dashboard for tracking 23 ETFs with real-time performance heatmaps, company logos, and interactive charts. Features a clean, business-ready interface with comprehensive international stock support.

🔗 **Repository**: [https://github.com/jayrosen-design/ETF-Tracker](https://github.com/jayrosen-design/ETF-Tracker)

## Supported ETFs (23 Total)
**AIQ, ARKG, ARKX, BBH, BOTZ, CHPY, CIBR, DRGN, ESPO, INDA, ITA, KWEB, LFGY, NLR, PAVE, QQQ, SCHD, SHLD, SMH, ULTY, URA, XLE, XLI**

## Features
- 🎨 **Professional UI**: Clean, modern dashboard with light theme and professional color scheme
- 📊 **Real-time Performance**: Live-updating heatmaps with proportional tile sizing
- 🏢 **Company Logos**: Intelligent logo fetching for US and international stocks
- 🌍 **International Support**: Enhanced logo search for Chinese, Hong Kong, and other international markets
- 📈 **TradingView Integration**: Click any holding to view detailed charts
- 🔄 **Smart Caching**: Optimized logo and data caching with failure handling
- 📱 **Responsive Design**: Works on desktop, tablet, and mobile devices

## Technology Stack
- **Backend**: Node.js + Express + Firecrawl for web scraping
- **Data Sources**: Google Sheets (ULTY) + StockAnalysis.com scraping (22 others)
- **Frontend**: HTML5 + Tailwind CSS + TradingView Widgets
- **Logo Sources**: Clearbit, Wikipedia, companieslogo.com with fallback mechanisms

## Quick Start

### Clone from GitHub
```bash
# Clone the repository
git clone https://github.com/jayrosen-design/ETF-Tracker.git
cd ETF-Tracker

# Install dependencies
npm install

# Start the server
npm run start

# Open in browser
http://localhost:3000
```

### Local Development
```bash
# Install dependencies
npm install

# Start the server
npm run start

# Open in browser
http://localhost:3000
```

**Development mode:**
```bash
npm run dev  # Uses nodemon for auto-restart
```

## Architecture

### Data Flow
1. **ETF Holdings**: Google Sheets (ULTY) or StockAnalysis.com scraping (others)
2. **Stock Quotes**: Mock real-time simulation (configurable for real APIs)
3. **Company Logos**: Multi-source intelligent fetching with caching
4. **Frontend**: Live-updating dashboard with 15-second refresh intervals

### Logo Intelligence System
- **US Stocks**: Clearbit API with company name variations
- **International Stocks**: Wikipedia, company domains, multiple search strategies
- **Caching**: 7-day TTL with failure state caching to prevent infinite loops
- **Fallback**: Static file serving for cached logos

### Performance Features
- **Proportional Sizing**: Tiles sized by portfolio weight percentage
- **Color Coding**: Professional red/green scale for performance visualization
- **Hover Effects**: Enhanced interaction with scaling and shadows
- **Loading States**: Professional spinners and progress indicators

## Configuration

### Adding Real Quote Data
Replace the mock `/api/quotes` endpoint in `server.js`:

```javascript
// Example: Finnhub integration
app.get('/api/quotes', async (req, res) => {
  const symbols = req.query.symbols.split(',');
  const quotes = await fetchFromFinnhub(symbols);
  res.json(quotes.map(q => ({ symbol: q.symbol, changePercent: q.dp })));
});
```

### Adding New ETFs
1. Add to `ETF_CONFIG` in `server.js`:
```javascript
NEWETF: {
  name: 'New ETF Name',
  type: 'stockanalysis',
  url: 'https://stockanalysis.com/etf/newetf/holdings/'
}
```

2. Add button to `index.html` (maintain alphabetical order)

### International ETF Logo Refresh
For ETFs with international holdings (KWEB, DRGN, SHLD), a refresh button appears to re-attempt logo fetching for companies without logos.

## File Structure
```
├── server.js              # Express server with ETF data scraping
├── public/
│   ├── index.html         # Main dashboard interface
│   └── logos/             # Cached company logos
├── package.json           # Dependencies and scripts
└── README.md             # This file
```

## Performance & Scaling
- **Caching**: 1-minute ETF data cache, 7-day logo cache
- **Rate Limiting**: Intelligent delays between scraping requests
- **Error Handling**: Graceful fallbacks for failed API calls
- **Memory Management**: Efficient caching with TTL cleanup

## Browser Support
- ✅ Chrome/Edge 88+
- ✅ Firefox 85+
- ✅ Safari 14+
- ✅ Mobile browsers (iOS Safari, Chrome Mobile)

## Contributing
1. Fork the repository: [https://github.com/jayrosen-design/ETF-Tracker](https://github.com/jayrosen-design/ETF-Tracker)
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Add new ETFs or enhance logo fetching
4. Test with multiple ETFs
5. Commit your changes: `git commit -am 'Add some feature'`
6. Push to the branch: `git push origin feature/your-feature-name`
7. Submit a pull request

## License
MIT License - see LICENSE file for details
