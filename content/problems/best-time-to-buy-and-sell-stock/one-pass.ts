function maxProfit(prices: number[]): number {
    let low: number = prices[0];  //@ init
    let best: number = 0;  //@ init
    for (const price of prices) {  //@ loop
        if (price < low) {  //@ new-min
            low = price;  //@ new-min
        } else {
            const profit: number = price - low;  //@ profit
            if (profit > best) {  //@ update-best
                best = profit;  //@ update-best
            }
        }
    }
    return best;  //@ return
}
