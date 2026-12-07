#region definitions
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next
#endregion
class Solution:
    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:
        prev = None  #@ init
        curr = head  #@ init
        while curr is not None:
            next = curr.next  #@ save-next
            curr.next = prev  #@ flip
            prev = curr  #@ advance
            curr = next  #@ advance
        return prev  #@ return
