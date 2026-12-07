// eslint-disable-next-line @typescript-eslint/no-unused-vars
var sumAll = function(nums) {
    let total = 0;  //@ init
    for (let i = 0; i < nums.length; i++) {
        total += (nums[i] + nums[i]) / 2;  //@ read
    }
    return total;  //@ return
};
