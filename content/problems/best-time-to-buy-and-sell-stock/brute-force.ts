function maxProfit(prices: number[]): number {
    const n: number = prices.length;  //@ init
    let best: number = 0;  //@ init
    for (let buy = 0; buy < n; buy++) {  //@ loop-buy
        for (let sell = buy + 1; sell < n; sell++) {  //@ check-sell
            const profit: number = prices[sell] - prices[buy];  //@ check-sell
            if (profit > best) {  //@ update-best
                best = profit;  //@ update-best
            }
        }
    }
    return best;  //@ return
}
