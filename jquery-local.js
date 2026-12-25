
function $(selector) {
    const els = typeof selector === "string" ? document.querySelectorAll(selector) : [selector];
    return {
        el: els[0],
        html(v) { if (v === undefined) return this.el ? this.el.innerHTML : ""; els.forEach(e => e.innerHTML = v); return this; },
        text(v) { if (v === undefined) return this.el ? this.el.innerText : ""; els.forEach(e => e.innerText = v); return this; },
        val(v) { if (v === undefined) return this.el ? this.el.value : ""; els.forEach(e => e.value = v); return this; },
        addClass(c) { els.forEach(e => e.classList.add(c)); return this; },
        removeClass(c) { els.forEach(e => e.classList.remove(c)); return this; },
        on(ev, fn) { els.forEach(e => e.addEventListener(ev, fn)); return this; }
    };
}
