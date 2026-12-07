var maxProfit = function(prices) {
    let low = prices[0];  //@ init
    let best = 0;  //@ init
    for (const price of prices) {  //@ loop
        if (price < low) {  //@ new-min
            low = price;  //@ new-min
        } else {
            const profit = price - low;  //@ profit
            if (profit > best) {  //@ update-best
                best = profit;  //@ update-best
            }
        }
    }
    return best;  //@ return
};
