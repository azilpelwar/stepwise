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
function invertTree(root: TreeNode | null): TreeNode | null {  //@ init
    if (root === null) {  //@ null
        return null;  //@ null, return
    }
    const left: TreeNode | null = invertTree(root.left);  //@ call
    const right: TreeNode | null = invertTree(root.right);  //@ call
    root.left = right;  //@ swap
    root.right = left;  //@ swap
    return root;  //@ return-up, return
}
