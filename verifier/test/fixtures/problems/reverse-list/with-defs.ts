//#region definitions
class ListNode {
  val: number;
  next: ListNode | null;
  constructor(val?: number, next?: ListNode | null) {
    this.val = val === undefined ? 0 : val;
    this.next = next === undefined ? null : next;
  }
}
//#endregion

function reverseList(head: ListNode | null): ListNode | null {
  let prev: ListNode | null = null;
  let node: ListNode | null = head;
  while (node) {
    const nxt: ListNode | null = node.next;
    node.next = prev;
    prev = node;
    node = nxt;
  }
  return prev;
}
