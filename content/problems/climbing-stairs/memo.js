var climbStairs = function(n) {
    const memo = new Map();  //@ init
    const climb = function(k) {  //@ call
        if (memo.has(k)) {  //@ memo-hit
            return memo.get(k);  //@ memo-hit
        }
        let ways;
        if (k <= 2) {  //@ base
            ways = k;  //@ base
        } else {
            ways = climb(k - 1) + climb(k - 2);
        }
        memo.set(k, ways);  //@ store
        return ways;
    };
    return climb(n);  //@ return
};
