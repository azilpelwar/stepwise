function twoSum(nums: number[], target: number): number[] {
    const n: number = nums.length;  //@ init
    for (let i = 0; i < n; i++) {  //@ loop-i
        for (let j = i + 1; j < n; j++) {  //@ check
            if (nums[i] + nums[j] === target) {  //@ check
                return [i, j];  //@ return
            }
        }
    }
    return [];
}
