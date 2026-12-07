#region definitions
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
#endregion
class Solution:
    def invertTree(self, root: Optional[TreeNode]) -> Optional[TreeNode]:  #@ init
        if root is None:  #@ null
            return None  #@ null, return
        left = self.invertTree(root.left)  #@ call
        right = self.invertTree(root.right)  #@ call
        root.left = right  #@ swap
        root.right = left  #@ swap
        return root  #@ return-up, return
