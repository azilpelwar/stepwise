class Solution:
    def topKFrequent(self, nums: List[int], k: int) -> List[int]:
        count = {}  #@ init
        for num in nums:  #@ count
            count[num] = count.get(num, 0) + 1  #@ count
        heap = []
        for num, freq in count.items():  #@ push
            heapq.heappush(heap, (freq, num))  #@ push, sift
            if len(heap) > k:  #@ evict
                heapq.heappop(heap)  #@ evict
        top = [num for freq, num in heap]  #@ collect
        return top  #@ return
