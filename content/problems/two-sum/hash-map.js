var twoSum = function(nums, target) {
    const seen = new Map();  //@ init
    for (let i = 0; i < nums.length; i++) {  //@ loop
        const num = nums[i];  //@ loop
        const need = target - num;  //@ compute-need
        if (seen.has(need)) {  //@ lookup
            return [seen.get(need), i];  //@ return
        }
        seen.set(num, i);  //@ insert
    }
    return [];
};
