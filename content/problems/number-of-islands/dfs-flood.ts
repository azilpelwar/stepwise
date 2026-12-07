function numIslands(grid: string[]): number {
    const rows = grid.length, cols = grid[0].length;  //@ init
    const seen: boolean[][] = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));  //@ init
    let count = 0;  //@ init

    const visit = (row: number, col: number): void => {
        if (row < 0 || row >= rows || col < 0 || col >= cols) {
            return;
        }
        if (grid[row][col] !== "1" || seen[row][col]) {
            return;  //@ dead-end
        }
        seen[row][col] = true;  //@ visit
        visit(row + 1, col);
        visit(row - 1, col);
        visit(row, col + 1);
        visit(row, col - 1);
    };

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {  //@ scan
            if (grid[r][c] === "1" && !seen[r][c]) {
                count += 1;  //@ new-island
                visit(r, c);
            }
        }
    }
    return count;  //@ return
}
