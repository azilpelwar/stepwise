function climbStairs(n: number): number {
    let a = 1, b = 1;  //@ init
    for (let i = 2; i <= n; i++) {  //@ loop
        const ways = a + b;  //@ combine
        [a, b] = [b, ways];  //@ shift
    }
    return b;  //@ return
}
