function lengthOfLongestSubstring(s: string): number {
    const window = new Set<string>();  //@ init
    let left: number = 0;  //@ init
    let best: number = 0;  //@ init
    for (let right = 0; right < s.length; right++) {  //@ extend
        while (window.has(s[right])) {  //@ shrink
            window.delete(s[left]);  //@ shrink
            left += 1;  //@ shrink
        }
        window.add(s[right]);  //@ add
        best = Math.max(best, right - left + 1);  //@ update-best
    }
    return best;  //@ return
}
