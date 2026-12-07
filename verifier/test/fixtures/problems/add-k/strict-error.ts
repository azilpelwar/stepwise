// Runs fine as JavaScript, but `k` is implicitly typed, which tsc --strict rejects (noImplicitAny).
function addK(nums: number[], k): number[] {
  return nums.map((x) => x + k);
}
