export function sumAll(nums: number[]): number {
    let total = 0;  //@ init
    for (let i = 0; i < nums.length; i++) {
        total += ((nums[i] ?? 0) + (nums[i] ?? 0)) / 2;  //@ read
    }
    return total;  //@ return
}
