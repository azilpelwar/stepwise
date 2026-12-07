class Solution:
    def isValid(self, s: str) -> bool:
        pairs = {")": "(", "]": "[", "}": "{"}  #@ init
        stack = []  #@ init
        for i, ch in enumerate(s):  #@ loop
            if ch in "([{":  #@ push
                stack.append(ch)  #@ push
            elif stack and stack[-1] == pairs[ch]:  #@ check-top
                stack.pop()  #@ pop
            else:
                return False  #@ fail, return
        return not stack  #@ return
