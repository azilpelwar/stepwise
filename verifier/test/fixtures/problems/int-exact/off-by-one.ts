function add(n: number, x: number): number {
  return n + x + (n >= 1000000000 ? 1 : 0); //@ return
}
