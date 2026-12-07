function merge(intervals: number[][]): number[][] {
    const events: [number, number][] = [];  //@ init
    const merged: number[][] = [];  //@ init
    let active: number = 0;  //@ init
    let begin: number = 0;  //@ init
    for (const [start, end] of intervals) {  //@ make-events
        events.push([start, 1]);  //@ make-events
        events.push([end, -1]);  //@ make-events
    }
    // at the same point, a start (+1) comes before an end (-1)
    events.sort((a, b) => a[0] - b[0] || b[1] - a[1]);  //@ sort-events
    for (const [point, delta] of events) {  //@ open, close
        if (delta === 1) {  //@ open
            if (active === 0) {  //@ open
                begin = point;  //@ open
            }
            active += 1;  //@ open
        } else {
            active -= 1;  //@ close
            if (active === 0) {  //@ close
                merged.push([begin, point]);  //@ close
            }
        }
    }
    return merged;  //@ return
}
