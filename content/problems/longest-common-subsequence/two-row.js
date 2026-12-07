var longestCommonSubsequence = function(text1, text2) {
    const m = text1.length, n = text2.length;  //@ init
    let prev = new Array(n + 1).fill(0);  //@ init
    for (let i = 1; i <= m; i++) {  //@ loop
        const curr = new Array(n + 1).fill(0);  //@ loop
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
};
