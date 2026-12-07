//#region definitions
function ListNode(val, next) {
  this.val = val === undefined ? 0 : val;
  this.next = next === undefined ? null : next;
}
//#endregion

var reverseList = function (head) {
  let prev = null;
  let node = head;
  while (node) {
    const nxt = node.next;
    node.next = prev;
    prev = node;
    node = nxt;
  }
  return prev;
};
