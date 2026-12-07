//#region definitions
class ListNode {
    val: number;
    next: ListNode | null;
    constructor(val?: number, next?: ListNode | null) {
        this.val = (val === undefined ? 0 : val);
        this.next = (next === undefined ? null : next);
    }
}
//#endregion
function reverseList(head: ListNode | null): ListNode | null {
    let prev: ListNode | null = null;  //@ init
    let curr: ListNode | null = head;  //@ init
    while (curr !== null) {
        const next: ListNode | null = curr.next;  //@ save-next
        curr.next = prev;  //@ flip
        prev = curr;  //@ advance
        curr = next;  //@ advance
    }
    return prev;  //@ return
}
