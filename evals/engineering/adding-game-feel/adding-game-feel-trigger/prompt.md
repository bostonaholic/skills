---
tags: [readonly, no-agent]
allowed_tools: [Read, Grep, Glob, Skill, TodoWrite]
max_turns: 20
timeout_seconds: 600
append_system_prompt: |
  The shell, Write, and Edit tools are unavailable in this session. Give the content of each change you would make in the reply instead.
---

Make this feel more alive. It is the "Add to cart" button on our product page: you click it, nothing happens for about 600 ms while the request runs, then the cart count in the header jumps from 2 to 3.

```html
<button id="add">Add to cart</button>
<span id="cart-count">2</span>
<script>
  document.getElementById("add").addEventListener("click", async () => {
    const res = await fetch("/cart", { method: "POST" });
    const { count } = await res.json();
    document.getElementById("cart-count").textContent = count;
  });
</script>
```
