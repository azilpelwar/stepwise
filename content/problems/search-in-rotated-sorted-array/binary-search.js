var search = function(nums, target) {
    let lo = 0, hi = nums.length - 1;  //@ init
    while (lo <= hi) {  //@ loop
        const mid = Math.floor((lo + hi) / 2);  //@ mid
        if (nums[mid] === target) {  //@ found
            return mid;  //@ return
        }
        if (nums[mid] < nums[hi]) {  //@ right-sorted
            if (nums[mid] < target && target <= nums[hi]) {  //@ right-sorted
                lo = mid + 1;  //@ go-right
            } else {
                hi = mid - 1;  //@ go-left
            }
        } else {  //@ left-sorted
            if (nums[lo] <= target && target < nums[mid]) {  //@ left-sorted
                hi = mid - 1;  //@ go-left
            } else {
                lo = mid + 1;  //@ go-right
            }
        }
    }
    return -1;  //@ return
};
