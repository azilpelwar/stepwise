//#region definitions
function ListNode(val, next) {
    this.val = (val === undefined ? 0 : val);
    this.next = (next === undefined ? null : next);
}
//#endregion
var reverseList = function(head) {
    let prev = null;  //@ init
    let curr = head;  //@ init
    while (curr !== null) {
        const next = curr.next;  //@ save-next
        curr.next = prev;  //@ flip
        prev = curr;  //@ advance
        curr = next;  //@ advance
    }
    return prev;  //@ return
};
