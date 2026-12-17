import type { LessonModule } from "../types/trace";

export const SANDBOX_STARTER_CODE = `# Free-Form Python Sandbox
# Edit or paste any Python code and click "Run & Trace"!

def merge_and_filter(nums, threshold):
    result = []
    for n in nums:
        if n >= threshold:
            result.append(n * 2)
    return result

values = [3, 8, 2, 10, 5]
filtered = merge_and_filter(values, 5)
print("Filtered:", filtered)
`;

export const LESSONS: LessonModule[] = [
  {
    id: "nested-loops-matrix",
    title: "Nested Loops & 2D Matrix",
    category: "Control Flow",
    difficulty: "Intermediate",
    description:
      "Observe how the outer loop pauses on each row while the inner loop completes every column iteration.",
    watchFor:
      "Notice how `r_idx` stays frozen while `c_idx` and `val` advance through each element of `row`.",
    concepts: ["Nested Iteration", "enumerate()", "Tuple Unpacking"],
    starterCode: `matrix = [
    [1, 2, 3],
    [4, 5, 6]
]
total = 0

for r_idx, row in enumerate(matrix):
    row_sum = 0
    for c_idx, val in enumerate(row):
        row_sum += val
        total += val
    print(f"Row {r_idx} sum = {row_sum}")

print("Grand total:", total)`,
  },
  {
    id: "branching-short-circuit",
    title: "Complex Conditions & Branching",
    category: "Control Flow",
    difficulty: "Beginner",
    description:
      "Trace how `if / elif / else` skips unmatched blocks and how boolean conditions route execution.",
    watchFor:
      "Watch which lines are skipped completely when an earlier condition evaluates to True.",
    concepts: ["if/elif/else", "Boolean Logic", "Control Flow Jumps"],
    starterCode: `def classify_order(amount, is_vip, has_coupon):
    if amount <= 0:
        return "invalid"
    elif is_vip and amount >= 100:
        discount = 0.25
    elif has_coupon or amount >= 200:
        discount = 0.15
    else:
        discount = 0.0

    final_price = amount * (1 - discount)
    return round(final_price, 2)

orders = [(150, True, False), (80, False, True), (50, False, False)]
for amt, vip, coupon in orders:
    price = classify_order(amt, vip, coupon)
    print(f"Order {amt} -> {price}")`,
  },
  {
    id: "loop-break-else",
    title: "break, continue & for...else",
    category: "Control Flow",
    difficulty: "Intermediate",
    description:
      "See the difference between `continue` (skipping to the next iteration) and `break` (bypassing the `else` clause).",
    watchFor:
      "Watch `for...else` execute ONLY when the loop finishes naturally without hitting `break`.",
    concepts: ["continue", "break", "for...else"],
    starterCode: `def find_first_even(nums):
    for n in nums:
        if n < 0:
            continue
        if n % 2 == 0:
            print("Found even:", n)
            break
    else:
        print("No positive even found")

find_first_even([-2, 3, 5, 8, 9])
find_first_even([-4, 1, 3, 5])`,
  },
  {
    id: "recursion-call-stack",
    title: "Recursion & Call Stack",
    category: "Functions & Stack",
    difficulty: "Intermediate",
    description:
      "Watch stack frames push onto the Call Stack during recursive calls and unwind in reverse order as values return.",
    watchFor:
      "Each `factorial(n)` call creates its own isolated frame with its own `n` variable!",
    concepts: ["Call Stack", "Base Case", "Stack Unwinding"],
    starterCode: `def factorial(n):
    if n <= 1:
        return 1
    sub = factorial(n - 1)
    result = n * sub
    return result

answer = factorial(4)
print("4! =", answer)`,
  },
  {
    id: "closures-legb",
    title: "Closures & Lexical Scope",
    category: "Functions & Stack",
    difficulty: "Advanced",
    description:
      "Discover how an inner function remembers variables from its enclosing scope even after the outer function has returned.",
    watchFor:
      "Look at `make_multiplier` returning `multiply`, and how `times3` retains `factor = 3`.",
    concepts: ["Closures", "First-Class Functions", "nonlocal"],
    starterCode: `def make_counter(start=0):
    count = start

    def increment(step=1):
        nonlocal count
        count += step
        return count

    return increment

counter_a = make_counter(10)
print(counter_a(2))
print(counter_a(5))`,
  },
  {
    id: "generators-yield",
    title: "Generators & Lazy yield",
    category: "Advanced Python",
    difficulty: "Advanced",
    description:
      "See how `yield` suspends a function's stack frame and resumes right where it left off on the next `next()` call.",
    watchFor:
      "Notice how execution jumps back into `fibonacci_gen` at the line right after `yield`!",
    concepts: ["Generators", "yield", "Lazy Evaluation"],
    starterCode: `def fibonacci_gen(limit):
    a, b = 0, 1
    count = 0
    while count < limit:
        yield a
        a, b = b, a + b
        count += 1

fibs = []
for val in fibonacci_gen(5):
    fibs.append(val)
print("Fibonacci:", fibs)`,
  },
  {
    id: "heap-mutable-refs",
    title: "Heap References & Aliasing",
    category: "Advanced Python",
    difficulty: "Intermediate",
    description:
      "Understand why `b = a` points two variables to the exact same list on the heap, whereas `a.copy()` allocates a new object.",
    watchFor:
      "Compare `obj_1` in the Heap panel when `alias` and `original` both point to the same ID.",
    concepts: ["Object Identity", "Aliasing", "Shallow Copy"],
    starterCode: `original = [10, 20]
alias = original
cloned = original.copy()

alias.append(30)
cloned.append(99)

print("original:", original)
print("alias:", alias)
print("cloned:", cloned)`,
  },
  {
    id: "decorators-wrapping",
    title: "Decorators & Wrapper Flow",
    category: "Advanced Python",
    difficulty: "Advanced",
    description:
      "Trace the exact order in which a `@decorator` wraps a function at definition time and intercepts calls at runtime.",
    watchFor:
      "Watch `wrapper()` run before and after `greet()` is actually entered.",
    concepts: ["Decorators", "Higher-Order Functions", "*args"],
    starterCode: `def log_call(fn):
    def wrapper(*args):
        print("-> Calling", fn.__name__)
        out = fn(*args)
        print("<- Finished", fn.__name__)
        return out
    return wrapper

@log_call
def greet(name):
    return f"Hello, {name}!"

msg = greet("Ada")
print(msg)`,
  },
];

/**
 * Repository interface so static repo lessons can later be swapped
 * for a database-backed API (e.g. Supabase / Postgres) without changing UI code.
 */
export interface LessonRepository {
  getAllLessons(): Promise<LessonModule[]>;
  getLessonById(id: string): Promise<LessonModule | undefined>;
}

export const localLessonRepository: LessonRepository = {
  async getAllLessons() {
    return LESSONS;
  },
  async getLessonById(id: string) {
    return LESSONS.find((lesson) => lesson.id === id);
  },
};

