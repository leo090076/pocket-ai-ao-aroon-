function sma(values, period) {
  if (values.length < period) return null;

  const recent = values.slice(-period);

  return recent.reduce((sum, value) => sum + value, 0) / period;
}

// Calculate Awesome Oscillator
function calculateAO(candles) {
  const median = candles.map(c =>
    (c.high + c.low) / 2
  );

  const current =
    sma(median, 5) - sma(median, 34);

  const previousMedian = median.slice(0, -1);

  const previous =
    sma(previousMedian, 5) -
    sma(previousMedian, 34);

  return { current, previous };
}

// Calculate Aroon Up and Down
function calculateAroon(candles, period = 25) {
  const window = candles.slice(-period);

  let highest = 0;
  let lowest = 0;

  for (let i = 1; i < window.length; i++) {
    if (window[i].high >= window[highest].high) {
      highest = i;
    }

    if (window[i].low <= window[lowest].low) {
      lowest = i;
    }
  }

  return {
    up: ((period - 1 - highest) / period) * 100,
    down: ((period - 1 - lowest) / period) * 100
  };
}

// Analyze one currency pair
function analyzeMarket(candles, pair) {
  if (!Array.isArray(candles) || candles.length < 60) {
    throw new Error(pair + ": At least 60 candles required.");
  }

  for (const c of candles) {
    if (
      !c ||
      !["open", "high", "low", "close"].every(
        key => Number.isFinite(c[key])
      ) ||
      c.high < Math.max(c.open, c.close) ||
      c.low > Math.min(c.open, c.close) ||
      c.high < c.low
    ) {
      throw new Error(pair + ": Invalid candle data.");
    }
  }

  const ao = calculateAO(candles);
  const aroon = calculateAroon(candles, 25);

  const last = candles[candles.length - 1];

  const bullishAO =
    ao.current > 0 && ao.current > ao.previous;

  const bearishAO =
    ao.current < 0 && ao.current < ao.previous;

  const bullishAroon =
    aroon.up >= 70 && aroon.up > aroon.down;

  const bearishAroon =
    aroon.down >= 70 && aroon.down > aroon.up;

  const bullishCandle = last.close > last.open;
  const bearishCandle = last.close < last.open;

  let signal = "WAIT";
  let reasons = [];

  if (bullishAO && bullishAroon && bullishCandle) {
    signal = "CALL";
    reasons = [
      "AO is positive and rising",
      "Aroon Up is strong",
      "Bullish candle confirmation"
    ];
  } else if (bearishAO && bearishAroon && bearishCandle) {
    signal = "PUT";
    reasons = [
      "AO is negative and falling",
      "Aroon Down is strong",
      "Bearish candle confirmation"
    ];
  } else {
    reasons = [
      "Waiting for indicator agreement and candle confirmation"
    ];
  }

  return {
    pair,
    signal,
    timeframe: "1 minute",
    expiration: "1 minute",
    awesomeOscillator: {
      current: Number(ao.current.toFixed(8)),
      previous: Number(ao.previous.toFixed(8))
    },
    aroon: {
      up: Number(aroon.up.toFixed(2)),
      down: Number(aroon.down.toFixed(2))
    },
    candlesAnalyzed: candles.length,
    reasons
  };
}

// Netlify function
exports.handler = async function(event) {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "POST method required" })
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");

    const markets = body.markets || {
      [body.pair || "EUR/USD OTC"]: body.candles
    };

    const results = {};

    for (const [pair, candles] of Object.entries(markets)) {
      results[pair] = analyzeMarket(candles, pair);
    }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        success: true,
        results
      })
    };

  } catch (error) {
    return {
      statusCode: 400,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        success: false,
        error: error.message
      })
    };
  }
};
