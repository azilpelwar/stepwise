function longestCommonSubsequence(text1: string, text2: string): number {
    const m = text1.length, n = text2.length;  //@ init
    let prev: number[] = new Array<number>(n + 1).fill(0);  //@ init
    for (let i = 1; i <= m; i++) {  //@ loop
        const curr: number[] = new Array<number>(n + 1).fill(0);  //@ loop
        for (let j = 1; j <= n; j++) {
            if (text1[i - 1] === text2[j - 1]) {
                curr[j] = prev[j - 1] + 1;  //@ match
            } else {
                curr[j] = Math.max(prev[j], curr[j - 1]);  //@ skip
            }
        }
        prev = curr;  //@ roll
    }
    return prev[n];  //@ return
}
