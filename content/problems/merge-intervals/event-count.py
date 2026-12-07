class Solution:
    def merge(self, intervals: List[List[int]]) -> List[List[int]]:
        events: List[Tuple[int, int]] = []  #@ init
        merged: List[List[int]] = []  #@ init
        active = 0  #@ init
        begin = 0  #@ init
        for start, end in intervals:  #@ make-events
            events.append((start, 1))  #@ make-events
            events.append((end, -1))  #@ make-events
        # at the same point, a start (+1) comes before an end (-1)
        events.sort(key=lambda a: (a[0], -a[1]))  #@ sort-events
        for point, delta in events:  #@ open, close
            if delta == 1:  #@ open
                if active == 0:  #@ open
                    begin = point  #@ open
                active += 1  #@ open
            else:
                active -= 1  #@ close
                if active == 0:  #@ close
                    merged.append([begin, point])  #@ close
        return merged  #@ return
