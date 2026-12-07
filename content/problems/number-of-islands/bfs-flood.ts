function numIslands(grid: string[]): number {
    const rows = grid.length, cols = grid[0].length;  //@ init
    const seen: boolean[][] = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));  //@ init
    let count = 0;  //@ init
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {  //@ scan
            if (grid[r][c] === "1" && !seen[r][c]) {
                count += 1;  //@ new-island
                seen[r][c] = true;  //@ new-island
                const queue: Array<[number, number]> = [[r, c]];  //@ new-island
                while (queue.length > 0) {
                    const [row, col] = queue.shift()!;  //@ dequeue
                    for (const [nr, nc] of [[row + 1, col], [row - 1, col], [row, col + 1], [row, col - 1]]) {
                        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === "1" && !seen[nr][nc]) {
                            seen[nr][nc] = true;  //@ enqueue
                            queue.push([nr, nc]);  //@ enqueue
                        }
                    }
                }
            }
        }
    }
    return count;  //@ return
}
