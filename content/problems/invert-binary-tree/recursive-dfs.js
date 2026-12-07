//#region definitions
function TreeNode(val, left, right) {
    this.val = (val === undefined ? 0 : val);
    this.left = (left === undefined ? null : left);
    this.right = (right === undefined ? null : right);
}
//#endregion
var invertTree = function(root) {  //@ init
    if (root === null) {  //@ null
        return null;  //@ null, return
    }
    const left = invertTree(root.left);  //@ call
    const right = invertTree(root.right);  //@ call
    root.left = right;  //@ swap
    root.right = left;  //@ swap
    return root;  //@ return-up, return
};
