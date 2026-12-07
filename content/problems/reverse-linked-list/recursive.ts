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
function reverseList(head: ListNode | null): ListNode | null {  //@ init
    if (head === null || head.next === null) {  //@ base
        return head;  //@ base, return
    }
    const newHead: ListNode | null = reverseList(head.next);  //@ call
    head.next.next = head;  //@ flip
    head.next = null;  //@ flip
    return newHead;  //@ return-up, return
}
