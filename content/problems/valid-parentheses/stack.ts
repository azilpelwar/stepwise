function isValid(s: string): boolean {
    const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };  //@ init
    const stack: string[] = [];  //@ init
    for (let i = 0; i < s.length; i++) {  //@ loop
        const ch = s[i];  //@ loop
        if ("([{".includes(ch)) {  //@ push
            stack.push(ch);  //@ push
        } else if (stack.length > 0 && stack[stack.length - 1] === pairs[ch]) {  //@ check-top
            stack.pop();  //@ pop
        } else {
            return false;  //@ fail, return
        }
    }
    return stack.length === 0;  //@ return
}
