class Solution:
    def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:
        unlocks = [[] for _ in range(numCourses)]  #@ init
        for course, before in prerequisites:
            unlocks[before].append(course)  #@ init
        # 0 = not seen, 1 = on the current path, 2 = finished
        state = [0] * numCourses  #@ init

        def visit(course: int) -> bool:
            state[course] = 1  #@ visit
            for later in unlocks[course]:  #@ follow
                if state[later] == 1:
                    return False  #@ back-edge
                if state[later] == 0 and not visit(later):
                    return False
            state[course] = 2  #@ finish
            return True  #@ finish

        ok = True
        for course in range(numCourses):
            if ok and state[course] == 0:
                ok = visit(course)
        return ok  #@ return
