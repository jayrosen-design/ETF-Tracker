import React, { useState, useEffect } from 'react';

// --- Mock Data ---
// In a real application, this data would be fetched from a backend API
// that scrapes the Google Sheet and gets live price updates.
const initialHoldings = [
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
    { ticker: 'GLXY', dailyChange: -4.98, marketValue: 71000000, weight: 0.8 },
];

// --- Helper Function to Determine Color ---
const getPerformanceColor = (change) => {
    if (change >= 3) return 'bg-green-600 hover:bg-green-500';
    if (change >= 2) return 'bg-green-500 hover:bg-green-400';
    if (change > 0) return 'bg-green-400 hover:bg-green-300';
    if (change === 0) return 'bg-gray-600 hover:bg-gray-500';
    if (change < 0 && change > -2) return 'bg-red-500 hover:bg-red-400';
    if (change <= -2 && change > -3) return 'bg-red-600 hover:bg-red-500';
    if (change <= -3) return 'bg-red-700 hover:bg-red-600';
    return 'bg-gray-600 hover:bg-gray-500';
};

// --- Color Legend Component ---
const ColorLegend = () => (
    <div className="flex justify-center items-center space-x-2 sm:space-x-4 mb-8 text-white text-xs sm:text-sm">
        <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-sm bg-red-700"></div>
            <span>&le; -3%</span>
        </div>
        <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-sm bg-red-600"></div>
            <span>-2%</span>
        </div>
        <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-sm bg-red-500"></div>
            <span>-1%</span>
        </div>
        <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-sm bg-gray-600"></div>
            <span>0%</span>
        </div>
        <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-sm bg-green-400"></div>
            <span>+1%</span>
        </div>
        <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-sm bg-green-500"></div>
            <span>+2%</span>
        </div>
        <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-sm bg-green-600"></div>
            <span>&ge; +3%</span>
        </div>
    </div>
);


// --- Main App Component ---
export default function App() {
    const [holdings, setHoldings] = useState([]);
    const [lastUpdated, setLastUpdated] = useState(new Date());

    useEffect(() => {
        // Initial sort and set of holdings
        const sortedHoldings = [...initialHoldings].sort((a, b) => b.marketValue - a.marketValue);
        setHoldings(sortedHoldings);

        // Simulate real-time data updates every 3 seconds
        const interval = setInterval(() => {
            setHoldings(prevHoldings =>
                prevHoldings.map(holding => {
                    const change = (Math.random() * 0.2 - 0.1); // Small random fluctuation
                    return {
                        ...holding,
                        dailyChange: parseFloat((holding.dailyChange + change).toFixed(2)),
                    };
                })
            );
            setLastUpdated(new Date());
        }, 3000);

        return () => clearInterval(interval);
    }, []);

    const sortedHoldings = holdings.sort((a, b) => b.marketValue - a.marketValue);

    return (
        <div className="bg-gray-900 min-h-screen font-sans text-white p-4 sm:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto">
                <header className="text-center mb-6">
                    <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-green-400">
                        ULTY ETF Holdings
                    </h1>
                    <p className="text-gray-400 mt-2 text-lg">
                        Real-Time Performance Heat Map
                    </p>
                    <p className="text-gray-500 text-sm mt-1">
                        Last updated: {lastUpdated.toLocaleTimeString()}
                    </p>
                </header>
                
                <ColorLegend />

                <main className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                    {sortedHoldings.map((holding) => (
                        <div
                            key={holding.ticker}
                            className={`rounded-lg p-4 flex flex-col justify-center items-center shadow-lg transition-all duration-300 ease-in-out transform hover:-translate-y-1 ${getPerformanceColor(holding.dailyChange)}`}
                        >
                            <div className="text-2xl sm:text-3xl font-bold">
                                {holding.ticker}
                            </div>
                            <div className={`text-lg sm:text-xl font-semibold mt-1 ${holding.dailyChange >= 0 ? 'text-white' : 'text-white'}`}>
                                {holding.dailyChange >= 0 ? '+' : ''}
                                {holding.dailyChange.toFixed(2)}%
                            </div>
                        </div>
                    ))}
                </main>

                <footer className="text-center mt-12 text-gray-500 text-sm">
                    <p>
                        Data is sourced from publicly available information and is for informational purposes only.
                    </p>
                    <p>
                        This is not financial advice. All holdings and values are subject to change.
                    </p>
                </footer>
            </div>
        </div>
    );
}
