class Solution:
    def longestCommonSubsequence(self, text1: str, text2: str) -> int:
        m, n = len(text1), len(text2)  #@ init
        dp = [[0] * (n + 1) for _ in range(m + 1)]  #@ init
        for i in range(1, m + 1):  #@ loop
            for j in range(1, n + 1):
                if text1[i - 1] == text2[j - 1]:
                    dp[i][j] = dp[i - 1][j - 1] + 1  #@ match
                else:
                    dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])  #@ skip
        # Walk back from the corner to collect the shared characters.
        common = []  #@ backtrack
        i, j = m, n  #@ backtrack
        while i > 0 and j > 0:  #@ backtrack
            if text1[i - 1] == text2[j - 1]:
                common.append(text1[i - 1])
                i -= 1
                j -= 1
            elif dp[i - 1][j] >= dp[i][j - 1]:
                i -= 1
            else:
                j -= 1
        return len(common)  #@ return
