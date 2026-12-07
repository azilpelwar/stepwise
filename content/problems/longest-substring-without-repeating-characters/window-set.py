class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        window = set()  #@ init
        left = 0  #@ init
        best = 0  #@ init
        for right in range(len(s)):  #@ extend
            while s[right] in window:  #@ shrink
                window.remove(s[left])  #@ shrink
                left += 1  #@ shrink
            window.add(s[right])  #@ add
            best = max(best, right - left + 1)  #@ update-best
        return best  #@ return
