#region definitions
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
#endregion
class Solution:
    def invertTree(self, root: Optional[TreeNode]) -> Optional[TreeNode]:
        if root is None:  #@ init
            return None  #@ return
        queue = deque([root])  #@ init
        while queue:
            node = queue.popleft()  #@ dequeue
            node.left, node.right = node.right, node.left  #@ swap
            if node.left is not None:
                queue.append(node.left)  #@ enqueue
            if node.right is not None:
                queue.append(node.right)  #@ enqueue
        return root  #@ return
