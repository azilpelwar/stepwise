function canFinish(numCourses: number, prerequisites: number[][]): boolean {
    const indegree: number[] = new Array(numCourses).fill(0);  //@ init
    const unlocks: number[][] = Array.from({ length: numCourses }, () => []);  //@ init
    for (const [course, before] of prerequisites) {
        unlocks[before].push(course);  //@ count-indegree
        indegree[course] += 1;  //@ count-indegree
    }
    const queue: number[] = [];
    for (let course = 0; course < numCourses; course++) {
        if (indegree[course] === 0) {
            queue.push(course);  //@ enqueue
        }
    }
    let taken = 0;
    while (queue.length > 0) {
        const course = queue.shift()!;  //@ take
        taken += 1;  //@ take
        for (const later of unlocks[course]) {
            indegree[later] -= 1;  //@ decrement
            if (indegree[later] === 0) {
                queue.push(later);  //@ enqueue
            }
        }
    }
    return taken === numCourses;  //@ return
}
