#region definitions
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next
#endregion
class Solution:
    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:  #@ init
        if head is None or head.next is None:  #@ base
            return head  #@ base, return
        newHead = self.reverseList(head.next)  #@ call
        head.next.next = head  #@ flip
        head.next = None  #@ flip
        return newHead  #@ return-up, return
