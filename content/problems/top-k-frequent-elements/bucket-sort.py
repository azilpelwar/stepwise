class Solution:
    def topKFrequent(self, nums: List[int], k: int) -> List[int]:
        count = {}  #@ init
        for num in nums:  #@ count
            count[num] = count.get(num, 0) + 1  #@ count
        buckets = [[] for _ in range(len(nums) + 1)]
        for num, freq in count.items():  #@ place
            buckets[freq].append(num)  #@ place
        top = []
        for freq in range(len(nums), 0, -1):  #@ scan-shelf
            for num in buckets[freq]:  #@ take
                top.append(num)  #@ take
                if len(top) == k:  #@ take
                    return top  #@ return
        return top  #@ return
