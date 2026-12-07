class Solution:
    def sumAll(self, nums: List[int]) -> int:
        total = 0  #@ init
        for i in range(len(nums)):  #@ loop
            num = nums[i]
            total += num  #@ add
        return total  #@ return
