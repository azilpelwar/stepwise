// eslint-disable-next-line @typescript-eslint/no-unused-vars
var sumAll = function(nums) {
    let total = 0;  //@ init
    for (let i = 0; i < nums.length; i++) {  //@ loop
        const num = nums[i];
        total += num;  //@ add
    }
    return total;  //@ return
};
