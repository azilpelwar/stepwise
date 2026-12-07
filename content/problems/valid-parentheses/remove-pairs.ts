function isValid(s: string): boolean {
    let removed = true;  //@ init
    while (removed) {  //@ pass-done
        removed = false;
        let i = 0;
        while (i + 1 < s.length) {  //@ scan
            if (["()", "[]", "{}"].includes(s.slice(i, i + 2))) {  //@ scan
                s = s.slice(0, i) + s.slice(i + 2);  //@ remove
                removed = true;  //@ remove
            } else {
                i += 1;  //@ scan
            }
        }
    }
    return s === "";  //@ return
}
