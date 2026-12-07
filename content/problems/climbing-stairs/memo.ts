function climbStairs(n: number): number {
    const memo = new Map<number, number>();  //@ init
    const climb = function(k: number): number {  //@ call
        if (memo.has(k)) {  //@ memo-hit
            return memo.get(k)!;  //@ memo-hit
        }
        let ways: number;
        if (k <= 2) {  //@ base
            ways = k;  //@ base
        } else {
            ways = climb(k - 1) + climb(k - 2);
        }
        memo.set(k, ways);  //@ store
        return ways;
    };
    return climb(n);  //@ return
}
