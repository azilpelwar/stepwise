class Solution:
    def climbStairs(self, n: int) -> int:  #@ init
        def climb(k: int) -> int:  #@ call
            if k <= 2:  #@ base
                return k  #@ base
            return climb(k - 1) + climb(k - 2)  #@ combine
        return climb(n)  #@ return
