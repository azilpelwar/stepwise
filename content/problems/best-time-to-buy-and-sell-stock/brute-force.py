class Solution:
    def maxProfit(self, prices: List[int]) -> int:
        n = len(prices)  #@ init
        best = 0  #@ init
        for buy in range(n):  #@ loop-buy
            for sell in range(buy + 1, n):  #@ check-sell
                profit = prices[sell] - prices[buy]  #@ check-sell
                if profit > best:  #@ update-best
                    best = profit  #@ update-best
        return best  #@ return
