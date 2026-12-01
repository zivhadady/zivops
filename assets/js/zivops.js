// Terminal intro animation. Built with DOM APIs only (no innerHTML) so it runs
// under the page's strict Content-Security-Policy (script-src 'self').
(function () {
    "use strict";

    var LINES = [
        { cmd: "whoami", out: ["ziv — DevOps & Cloud Infrastructure Engineer"] },
        { cmd: "cat principles.yaml", out: [
            "access:   least-privilege",
            "infra:    as-code (terraform, ansible)",
            "delivery: gated (tests → scan → sbom → argo cd)",
            "secrets:  never-in-git"
        ] },
        { cmd: "kubectl auth can-i '*' '*' --as=ci-bot", out: ["no"], tone: "ok" },
        { cmd: "git log --oneline -1", out: ["main  infra: enforce RBAC + branch protection"] }
    ];

    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function el(tag, cls, text) {
        var node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text) node.textContent = text;
        return node;
    }

    function promptLine(body) {
        var p = el("p");
        p.appendChild(el("span", "prompt", "$"));
        var typed = el("span", "typed");
        p.appendChild(typed);
        body.appendChild(p);
        return { line: p, typed: typed };
    }

    function outputBlock(body, lines, tone) {
        var p = el("p", "output" + (tone ? " output-" + tone : ""));
        lines.forEach(function (text, i) {
            if (i) p.appendChild(document.createElement("br"));
            p.appendChild(document.createTextNode(text));
        });
        body.appendChild(p);
        body.scrollTop = body.scrollHeight;
    }

    function renderStatic(body) {
        body.textContent = "";
        LINES.forEach(function (entry) {
            promptLine(body).typed.textContent = entry.cmd;
            outputBlock(body, entry.out, entry.tone);
        });
    }

    function animate(body) {
        var index = 0;

        function next() {
            if (index >= LINES.length) {
                setTimeout(function () { body.textContent = ""; index = 0; next(); }, 7000);
                return;
            }
            var entry = LINES[index++];
            var parts = promptLine(body);
            var cursor = el("span", "cursor");
            parts.line.appendChild(cursor);
            var i = 0;
            (function type() {
                if (i < entry.cmd.length) {
                    parts.typed.textContent += entry.cmd.charAt(i++);
                    setTimeout(type, 30 + Math.random() * 40);
                } else {
                    cursor.remove();
                    setTimeout(function () {
                        outputBlock(body, entry.out, entry.tone);
                        setTimeout(next, 700);
                    }, 250);
                }
            })();
        }

        body.textContent = "";
        next();
    }

    document.addEventListener("DOMContentLoaded", function () {
        var body = document.getElementById("terminal-body");
        if (!body) return;
        if (reduceMotion) renderStatic(body); else animate(body);
    });
})();
