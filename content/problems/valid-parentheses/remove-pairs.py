class Solution:
    def isValid(self, s: str) -> bool:
        removed = True  #@ init
        while removed:  #@ pass-done
            removed = False
            i = 0
            while i + 1 < len(s):  #@ scan
                if s[i:i + 2] in ("()", "[]", "{}"):  #@ scan
                    s = s[:i] + s[i + 2:]  #@ remove
                    removed = True  #@ remove
                else:
                    i += 1  #@ scan
        return s == ""  #@ return
