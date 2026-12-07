function addK(nums: number[], k: number): number[] {
  const out: number[] = []; //@ init
  for (const x of nums) { //@ loop
    out.push(x + k);
  }
  return out; //@ return
}
