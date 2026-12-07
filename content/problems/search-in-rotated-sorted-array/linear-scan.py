class Solution:
    def search(self, nums: List[int], target: int) -> int:
        n = len(nums)  #@ init
        for i in range(n):  #@ loop
            if nums[i] == target:  #@ check
                return i  #@ return
        return -1  #@ return
