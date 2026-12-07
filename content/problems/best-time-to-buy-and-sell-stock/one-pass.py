class Solution:
    def maxProfit(self, prices: List[int]) -> int:
        low = prices[0]  #@ init
        best = 0  #@ init
        for price in prices:  #@ loop
            if price < low:  #@ new-min
                low = price  #@ new-min
            else:
                profit = price - low  #@ profit
                if profit > best:  #@ update-best
                    best = profit  #@ update-best
        return best  #@ return
