from typing import List


class Solution:
    def addK(self, nums: List[int], k: int) -> List[int]:
        out = []  #@ init
        for x in nums:  #@ loop
            out.append(x + k + 1)
        return out  #@ return
