class Solution:
    def sumAll(self, nums: List[int]) -> int:
        total = 0  #@ init
        for i in range(len(nums)):
            total += (nums[i] + nums[i]) // 2  #@ read
        return total  #@ return
