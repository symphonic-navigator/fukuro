// Small arithmetic for values in content files: + - * /, parentheses, floor, ceil, min, max and
// named values such as level, class.fighter, mod.str or state.kills. Deliberately no conditions,
// loops or assignment: anything that needs those is a handler.

export type Expr = number | string

type Node =
  | { op: 'num'; value: number }
  | { op: 'name'; name: string }
  | { op: 'neg'; arg: Node }
  | { op: '+' | '-' | '*' | '/'; left: Node; right: Node }
  | { op: 'call'; fn: string; args: Node[] }

const FUNCTIONS: Record<string, (args: number[]) => number> = {
  floor: ([a]) => Math.floor(a!),
  ceil: ([a]) => Math.ceil(a!),
  min: (args) => Math.min(...args),
  max: (args) => Math.max(...args),
}

const cache = new Map<string, Node>()

export function parseExpr(source: string): Node {
  const known = cache.get(source)
  if (known) return known
  const tokens = source.match(/\d+(?:\.\d+)?|[a-zA-Z][\w-]*(?:\.[\w-]+)*|[-+*/(),]|\S/g) ?? []
  let at = 0
  const fail = (message: string): never => {
    throw new Error(`cannot read the value "${source}": ${message}`)
  }
  const expect = (token: string) => {
    if (tokens[at] !== token) fail(`expected "${token}" but found "${tokens[at] ?? 'the end'}"`)
    at++
  }
  const sum = (): Node => {
    let left = product()
    while (tokens[at] === '+' || tokens[at] === '-') left = { op: tokens[at++] as '+' | '-', left, right: product() }
    return left
  }
  const product = (): Node => {
    let left = unary()
    while (tokens[at] === '*' || tokens[at] === '/') left = { op: tokens[at++] as '*' | '/', left, right: unary() }
    return left
  }
  const unary = (): Node => {
    const token = tokens[at]
    if (token === undefined) return fail('it ends too early')
    if (token === '-') {
      at++
      return { op: 'neg', arg: unary() }
    }
    if (token === '(') {
      at++
      const inner = sum()
      expect(')')
      return inner
    }
    if (/^\d/.test(token)) {
      at++
      return { op: 'num', value: Number(token) }
    }
    if (/^[a-zA-Z]/.test(token)) {
      at++
      if (tokens[at] !== '(') return { op: 'name', name: token }
      if (!(token in FUNCTIONS)) fail(`there is no function "${token}", only ${Object.keys(FUNCTIONS).join(', ')}`)
      at++
      const args = [sum()]
      while (tokens[at] === ',') {
        at++
        args.push(sum())
      }
      expect(')')
      return { op: 'call', fn: token, args }
    }
    return fail(`"${token}" is not allowed here`)
  }
  const node = sum()
  if (at < tokens.length) fail(`"${tokens[at]}" is not allowed here`)
  cache.set(source, node)
  return node
}

export function evalExpr(expr: Expr, lookup: (name: string) => number): number {
  if (typeof expr === 'number') return expr
  const run = (node: Node): number => {
    switch (node.op) {
      case 'num': return node.value
      case 'name': return lookup(node.name)
      case 'neg': return -run(node.arg)
      case '+': return run(node.left) + run(node.right)
      case '-': return run(node.left) - run(node.right)
      case '*': return run(node.left) * run(node.right)
      case '/': return run(node.left) / run(node.right)
      case 'call': return FUNCTIONS[node.fn]!(node.args.map(run))
    }
  }
  return run(parseExpr(expr))
}

export function exprNames(expr: Expr): string[] {
  if (typeof expr === 'number') return []
  const names: string[] = []
  const walk = (node: Node): void => {
    if (node.op === 'name') names.push(node.name)
    else if (node.op === 'neg') walk(node.arg)
    else if (node.op === 'call') node.args.forEach(walk)
    else if (node.op !== 'num') {
      walk(node.left)
      walk(node.right)
    }
  }
  walk(parseExpr(expr))
  return names
}

/** "2d6+3", "1d8", "4" */
export function parseDice(text: string): { count: number; sides: number; bonus: number } {
  const match = /^(?:(\d+)d(\d+))?\s*(?:([+-]?)\s*(\d+))?$/.exec(text.trim())
  if (!match || text.trim() === '') throw new Error(`"${text}" is not a dice expression such as 2d6+3`)
  return {
    count: Number(match[1] ?? 0),
    sides: Number(match[2] ?? 0),
    bonus: Number(match[4] ?? 0) * (match[3] === '-' ? -1 : 1),
  }
}
