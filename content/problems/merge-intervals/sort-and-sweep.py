class Solution:
    def merge(self, intervals: List[List[int]]) -> List[List[int]]:
        merged: List[List[int]] = []  #@ init
        intervals.sort(key=lambda a: a[0])  #@ sort
        for start, end in intervals:  #@ loop
            if merged and start <= merged[-1][1]:  #@ loop
                merged[-1][1] = max(merged[-1][1], end)  #@ extend
            else:
                merged.append([start, end])  #@ start-new
        return merged  #@ return
