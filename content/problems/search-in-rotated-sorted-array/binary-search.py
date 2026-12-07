class Solution:
    def search(self, nums: List[int], target: int) -> int:
        lo, hi = 0, len(nums) - 1  #@ init
        while lo <= hi:  #@ loop
            mid = (lo + hi) // 2  #@ mid
            if nums[mid] == target:  #@ found
                return mid  #@ return
            if nums[mid] < nums[hi]:  #@ right-sorted
                if nums[mid] < target <= nums[hi]:  #@ right-sorted
                    lo = mid + 1  #@ go-right
                else:
                    hi = mid - 1  #@ go-left
            else:  #@ left-sorted
                if nums[lo] <= target < nums[mid]:  #@ left-sorted
                    hi = mid - 1  #@ go-left
                else:
                    lo = mid + 1  #@ go-right
        return -1  #@ return
