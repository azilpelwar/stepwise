var lengthOfLongestSubstring = function(s) {
    const lastSeen = new Map();  //@ init
    let left = 0;  //@ init
    let best = 0;  //@ init
    for (let right = 0; right < s.length; right++) {  //@ extend
        const ch = s[right];  //@ extend
        if (lastSeen.has(ch) && lastSeen.get(ch) >= left) {  //@ lookup
            left = lastSeen.get(ch) + 1;  //@ jump
        }
        lastSeen.set(ch, right);  //@ record
        best = Math.max(best, right - left + 1);  //@ update-best
    }
    return best;  //@ return
};
