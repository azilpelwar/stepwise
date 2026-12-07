var topKFrequent = function(nums, k) {
    const count = new Map();  //@ init
    for (const num of nums) {  //@ count
        count.set(num, (count.get(num) ?? 0) + 1);  //@ count
    }
    const buckets = Array.from({ length: nums.length + 1 }, () => []);
    for (const [num, freq] of count) {  //@ place
        buckets[freq].push(num);  //@ place
    }
    const top = [];
    for (let freq = nums.length; freq > 0; freq--) {  //@ scan-shelf
        for (const num of buckets[freq]) {  //@ take
            top.push(num);  //@ take
            if (top.length === k) {  //@ take
                return top;  //@ return
            }
        }
    }
    return top;  //@ return
};
