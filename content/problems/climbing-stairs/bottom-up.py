class Solution:
    def climbStairs(self, n: int) -> int:
        a, b = 1, 1  #@ init
        for i in range(2, n + 1):  #@ loop
            ways = a + b  #@ combine
            a, b = b, ways  #@ shift
        return b  #@ return
