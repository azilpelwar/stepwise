function climbStairs(n: number): number {  //@ init
    const climb = function(k: number): number {  //@ call
        if (k <= 2) {  //@ base
            return k;  //@ base
        }
        return climb(k - 1) + climb(k - 2);  //@ combine
    };
    return climb(n);  //@ return
}
