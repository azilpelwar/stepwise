//#region definitions
function ListNode(val, next) {
    this.val = (val === undefined ? 0 : val);
    this.next = (next === undefined ? null : next);
}
//#endregion
var reverseList = function(head) {  //@ init
    if (head === null || head.next === null) {  //@ base
        return head;  //@ base, return
    }
    const newHead = reverseList(head.next);  //@ call
    head.next.next = head;  //@ flip
    head.next = null;  //@ flip
    return newHead;  //@ return-up, return
};
