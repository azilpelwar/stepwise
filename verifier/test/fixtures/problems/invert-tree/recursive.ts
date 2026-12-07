function invertTree(root: TreeNode | null): TreeNode | null {
  if (root === null) return null;
  const left: TreeNode | null = invertTree(root.left);
  root.left = invertTree(root.right);
  root.right = left;
  return root;
}
