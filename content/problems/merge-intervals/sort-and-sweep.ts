function merge(intervals: number[][]): number[][] {
    const merged: number[][] = [];  //@ init
    intervals.sort((a, b) => a[0] - b[0]);  //@ sort
    for (const [start, end] of intervals) {  //@ loop
        if (merged.length > 0 && start <= merged[merged.length - 1][1]) {  //@ loop
            merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], end);  //@ extend
        } else {
            merged.push([start, end]);  //@ start-new
        }
    }
    return merged;  //@ return
}
