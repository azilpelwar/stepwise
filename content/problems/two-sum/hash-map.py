class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        seen = {}  #@ init
        for i, num in enumerate(nums):  #@ loop
            need = target - num  #@ compute-need
            if need in seen:  #@ lookup
                return [seen[need], i]  #@ return
            seen[num] = i  #@ insert
        return []
