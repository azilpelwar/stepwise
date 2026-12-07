var addK = function (nums, k) {
  const out = []; //@ init
  for (const x of nums) {
    //@ loop
    out.push(x + k);
  }
  return out; //@ return
};
