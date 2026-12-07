var search = function(nums, target) {
    const n = nums.length;  //@ init
    for (let i = 0; i < n; i++) {  //@ loop
        if (nums[i] === target) {  //@ check
            return i;  //@ return
        }
    }
    return -1;  //@ return
};
