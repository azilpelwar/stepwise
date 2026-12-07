class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        lastSeen = {}  #@ init
        left = 0  #@ init
        best = 0  #@ init
        for right in range(len(s)):  #@ extend
            ch = s[right]  #@ extend
            if ch in lastSeen and lastSeen[ch] >= left:  #@ lookup
                left = lastSeen[ch] + 1  #@ jump
            lastSeen[ch] = right  #@ record
            best = max(best, right - left + 1)  #@ update-best
        return best  #@ return
