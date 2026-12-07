//#region definitions
class TreeNode {
    val: number;
    left: TreeNode | null;
    right: TreeNode | null;
    constructor(val?: number, left?: TreeNode | null, right?: TreeNode | null) {
        this.val = (val === undefined ? 0 : val);
        this.left = (left === undefined ? null : left);
        this.right = (right === undefined ? null : right);
    }
}
//#endregion
function invertTree(root: TreeNode | null): TreeNode | null {
    if (root === null) {  //@ init
        return null;  //@ return
    }
    const queue: TreeNode[] = [root];  //@ init
    while (queue.length > 0) {
        const node = queue.shift()!;  //@ dequeue
        [node.left, node.right] = [node.right, node.left];  //@ swap
        if (node.left !== null) {
            queue.push(node.left);  //@ enqueue
        }
        if (node.right !== null) {
            queue.push(node.right);  //@ enqueue
        }
    }
    return root;  //@ return
}
