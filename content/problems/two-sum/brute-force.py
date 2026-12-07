class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        n = len(nums)  #@ init
        for i in range(n):  #@ loop-i
            for j in range(i + 1, n):  #@ check
                if nums[i] + nums[j] == target:  #@ check
                    return [i, j]  #@ return
        return []
