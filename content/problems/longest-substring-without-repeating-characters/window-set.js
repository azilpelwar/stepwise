var lengthOfLongestSubstring = function(s) {
    const window = new Set();  //@ init
    let left = 0;  //@ init
    let best = 0;  //@ init
    for (let right = 0; right < s.length; right++) {  //@ extend
        while (window.has(s[right])) {  //@ shrink
            window.delete(s[left]);  //@ shrink
            left += 1;  //@ shrink
        }
        window.add(s[right]);  //@ add
        best = Math.max(best, right - left + 1);  //@ update-best
    }
    return best;  //@ return
};
