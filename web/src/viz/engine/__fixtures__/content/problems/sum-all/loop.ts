//#region helpers
export function unused(): number {
    return 0;  //@ helper-only
}
//#endregion
export function sumAll(nums: number[]): number {
    let total = 0;  //@ init
    for (let i = 0; i < nums.length; i++) {  //@ loop
        const num = nums[i] ?? 0;
        total += num;  //@ add
    }
    return total;  //@ return
}
