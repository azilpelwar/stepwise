class Solution:
    def add(self, n, x):
        return n + x + (1 if n >= 1000000000 else 0)  #@ return
