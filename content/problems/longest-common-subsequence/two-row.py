class Solution:
    def longestCommonSubsequence(self, text1: str, text2: str) -> int:
        m, n = len(text1), len(text2)  #@ init
        prev = [0] * (n + 1)  #@ init
        for i in range(1, m + 1):  #@ loop
            curr = [0] * (n + 1)  #@ loop
            for j in range(1, n + 1):
                if text1[i - 1] == text2[j - 1]:
                    curr[j] = prev[j - 1] + 1  #@ match
                else:
                    curr[j] = max(prev[j], curr[j - 1])  #@ skip
            prev = curr  #@ roll
        return prev[n]  #@ return
