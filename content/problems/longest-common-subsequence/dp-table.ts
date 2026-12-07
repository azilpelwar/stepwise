function longestCommonSubsequence(text1: string, text2: string): number {
    const m = text1.length, n = text2.length;  //@ init
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));  //@ init
    for (let i = 1; i <= m; i++) {  //@ loop
        for (let j = 1; j <= n; j++) {
            if (text1[i - 1] === text2[j - 1]) {
                dp[i][j] = dp[i - 1][j - 1] + 1;  //@ match
            } else {
                dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);  //@ skip
            }
        }
    }
    // Walk back from the corner to collect the shared characters.
    const common: string[] = [];  //@ backtrack
    let i = m, j = n;  //@ backtrack
    while (i > 0 && j > 0) {  //@ backtrack
        if (text1[i - 1] === text2[j - 1]) {
            common.push(text1[i - 1]);
            i -= 1;
            j -= 1;
        } else if (dp[i - 1][j] >= dp[i][j - 1]) {
            i -= 1;
        } else {
            j -= 1;
        }
    }
    return common.length;  //@ return
}
