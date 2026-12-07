class Solution:
    def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:
        indegree = [0] * numCourses  #@ init
        unlocks = [[] for _ in range(numCourses)]  #@ init
        for course, before in prerequisites:
            unlocks[before].append(course)  #@ count-indegree
            indegree[course] += 1  #@ count-indegree
        queue = deque()
        for course in range(numCourses):
            if indegree[course] == 0:
                queue.append(course)  #@ enqueue
        taken = 0
        while queue:
            course = queue.popleft()  #@ take
            taken += 1  #@ take
            for later in unlocks[course]:
                indegree[later] -= 1  #@ decrement
                if indegree[later] == 0:
                    queue.append(later)  #@ enqueue
        return taken == numCourses  #@ return
