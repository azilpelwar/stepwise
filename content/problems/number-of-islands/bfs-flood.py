class Solution:
    def numIslands(self, grid: List[str]) -> int:
        rows, cols = len(grid), len(grid[0])  #@ init
        seen = [[False] * cols for _ in range(rows)]  #@ init
        count = 0  #@ init
        for r in range(rows):
            for c in range(cols):  #@ scan
                if grid[r][c] == "1" and not seen[r][c]:
                    count += 1  #@ new-island
                    seen[r][c] = True  #@ new-island
                    queue = deque([(r, c)])  #@ new-island
                    while queue:
                        row, col = queue.popleft()  #@ dequeue
                        for nr, nc in ((row + 1, col), (row - 1, col), (row, col + 1), (row, col - 1)):
                            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == "1" and not seen[nr][nc]:
                                seen[nr][nc] = True  #@ enqueue
                                queue.append((nr, nc))  #@ enqueue
        return count  #@ return
