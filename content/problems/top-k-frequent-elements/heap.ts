//#region helpers
class MinHeap {
    items: [number, number][];
    constructor() {
        this.items = [];
    }
    less(a: [number, number], b: [number, number]): boolean {
        return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
    }
    push(item: [number, number]): void {
        const items = this.items;
        items.push(item);
        let i = items.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (!this.less(items[i], items[parent])) break;
            [items[i], items[parent]] = [items[parent], items[i]];
            i = parent;
        }
    }
    pop(): [number, number] | undefined {
        const items = this.items;
        const root = items[0];
        const last = items.pop()!;
        if (items.length > 0) {
            items[0] = last;
            let i = 0;
            while (true) {
                const left = 2 * i + 1;
                const right = left + 1;
                let small = i;
                if (left < items.length && this.less(items[left], items[small])) small = left;
                if (right < items.length && this.less(items[right], items[small])) small = right;
                if (small === i) break;
                [items[i], items[small]] = [items[small], items[i]];
                i = small;
            }
        }
        return root;
    }
}
//#endregion

function topKFrequent(nums: number[], k: number): number[] {
    const count = new Map<number, number>();  //@ init
    for (const num of nums) {  //@ count
        count.set(num, (count.get(num) ?? 0) + 1);  //@ count
    }
    const heap = new MinHeap();
    for (const [num, freq] of count) {  //@ push
        heap.push([freq, num]);  //@ push, sift
        if (heap.items.length > k) {  //@ evict
            heap.pop();  //@ evict
        }
    }
    const top = heap.items.map(([freq, num]) => num);  //@ collect
    return top;  //@ return
}
