function search(nums: number[], target: number): number {
    const n: number = nums.length;  //@ init
    for (let i = 0; i < n; i++) {  //@ loop
        if (nums[i] === target) {  //@ check
            return i;  //@ return
        }
    }
    return -1;  //@ return
}
