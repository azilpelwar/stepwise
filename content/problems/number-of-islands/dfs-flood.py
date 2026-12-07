class Solution:
    def numIslands(self, grid: List[str]) -> int:
        rows, cols = len(grid), len(grid[0])  #@ init
        seen = [[False] * cols for _ in range(rows)]  #@ init
        count = 0  #@ init

        def visit(row: int, col: int) -> None:
            if row < 0 or row >= rows or col < 0 or col >= cols:
                return
            if grid[row][col] != "1" or seen[row][col]:
                return  #@ dead-end
            seen[row][col] = True  #@ visit
            visit(row + 1, col)
            visit(row - 1, col)
            visit(row, col + 1)
            visit(row, col - 1)

        for r in range(rows):
            for c in range(cols):  #@ scan
                if grid[r][c] == "1" and not seen[r][c]:
                    count += 1  #@ new-island
                    visit(r, c)
        return count  #@ return
