function lengthOfLongestSubstring(s: string): number {
    const lastSeen = new Map<string, number>();  //@ init
    let left: number = 0;  //@ init
    let best: number = 0;  //@ init
    for (let right = 0; right < s.length; right++) {  //@ extend
        const ch: string = s[right];  //@ extend
        if (lastSeen.has(ch) && lastSeen.get(ch)! >= left) {  //@ lookup
            left = lastSeen.get(ch)! + 1;  //@ jump
        }
        lastSeen.set(ch, right);  //@ record
        best = Math.max(best, right - left + 1);  //@ update-best
    }
    return best;  //@ return
}
