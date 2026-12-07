class Solution:
    def climbStairs(self, n: int) -> int:
        memo: Dict[int, int] = {}  #@ init
        def climb(k: int) -> int:  #@ call
            if k in memo:  #@ memo-hit
                return memo[k]  #@ memo-hit
            if k <= 2:  #@ base
                ways = k  #@ base
            else:
                ways = climb(k - 1) + climb(k - 2)
            memo[k] = ways  #@ store
            return ways
        return climb(n)  #@ return
