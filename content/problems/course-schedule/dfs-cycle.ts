function canFinish(numCourses: number, prerequisites: number[][]): boolean {
    const unlocks: number[][] = Array.from({ length: numCourses }, () => []);  //@ init
    for (const [course, before] of prerequisites) {
        unlocks[before].push(course);  //@ init
    }
    // 0 = not seen, 1 = on the current path, 2 = finished
    const state: number[] = new Array(numCourses).fill(0);  //@ init

    const visit = (course: number): boolean => {
        state[course] = 1;  //@ visit
        for (const later of unlocks[course]) {  //@ follow
            if (state[later] === 1) {
                return false;  //@ back-edge
            }
            if (state[later] === 0 && !visit(later)) {
                return false;
            }
        }
        state[course] = 2;  //@ finish
        return true;  //@ finish
    };

    let ok = true;
    for (let course = 0; course < numCourses; course++) {
        if (ok && state[course] === 0) {
            ok = visit(course);
        }
    }
    return ok;  //@ return
}
