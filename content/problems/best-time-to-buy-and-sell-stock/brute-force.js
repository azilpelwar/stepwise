var maxProfit = function(prices) {
    const n = prices.length;  //@ init
    let best = 0;  //@ init
    for (let buy = 0; buy < n; buy++) {  //@ loop-buy
        for (let sell = buy + 1; sell < n; sell++) {  //@ check-sell
            const profit = prices[sell] - prices[buy];  //@ check-sell
            if (profit > best) {  //@ update-best
                best = profit;  //@ update-best
            }
        }
    }
    return best;  //@ return
};
