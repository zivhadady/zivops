// ZivOps page behaviour. DOM APIs only (no innerHTML, no inline styles) so it
// runs under the page's strict Content-Security-Policy (script-src 'self').
(function () {
    "use strict";

    var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    function el(tag, cls, text) {
        var node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text) node.textContent = text;
        return node;
    }

    /* ------------------------------------------------------------------
       Terminal: a change travelling from push to production
    ------------------------------------------------------------------ */
    var LINES = [
        { cmd: "git push origin feat/pipeline-world", out: ["PR opened · checks queued"] },
        { cmd: "gh pr checks", out: ["✓ Build & Validate HTML Links   pass"], tone: "ok" },
        { cmd: "kubectl auth can-i '*' '*' --as=ci-bot", out: ["no"], tone: "ok" },
        { cmd: "gh pr merge", out: ["✓ merged into main · deploy-pages started"], tone: "ok" },
        { cmd: "gh run watch", out: [
            "✓ configure-pages",
            "✓ jekyll build + validate_links.py",
            "✓ upload-pages-artifact",
            "✓ deploy-pages → zivhadady.github.io/zivops"
        ], tone: "ok" }
    ];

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

    function initTerminal() {
        var body = document.getElementById("terminal-body");
        if (!body) return;
        var bar = document.querySelector(".run-bar");

        if (reduceMotion) {
            body.textContent = "";
            LINES.forEach(function (entry) {
                promptLine(body).typed.textContent = entry.cmd;
                outputBlock(body, entry.out, entry.tone);
            });
            return;
        }

        var index = 0;
        function setProgress() {
            if (!bar) return;
            bar.firstElementChild.style.transform = "scaleX(" + (index / LINES.length) + ")";
            bar.classList.toggle("is-done", index >= LINES.length);
        }
        function next() {
            setProgress();
            if (index >= LINES.length) {
                setTimeout(function () { body.textContent = ""; index = 0; next(); }, 6500);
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
                    setTimeout(type, 28 + Math.random() * 38);
                } else {
                    cursor.remove();
                    setTimeout(function () {
                        outputBlock(body, entry.out, entry.tone);
                        setTimeout(next, 750);
                    }, 280);
                }
            })();
        }
        body.textContent = "";
        next();
    }

    /* ------------------------------------------------------------------
       Pipeline world: pan / zoom camera over a 2640 x 900 map
    ------------------------------------------------------------------ */
    var WORLD_W = 2640, WORLD_H = 900, FOCUS_Y = 510;
    var ZONES = { repo: 220, ci: 660, gates: 1100, merge: 1540, deploy: 1980, observe: 2420 };
    var ORDER = ["repo", "ci", "gates", "merge", "deploy", "observe"];

    function initWorld() {
        var root = document.querySelector("[data-world]");
        if (!root) return;
        var viewport = root.querySelector(".world-viewport");
        var canvas = root.querySelector(".world-canvas");
        var svg = root.querySelector(".world-svg");
        var mmView = root.querySelector(".mm-view");
        var minimap = root.querySelector(".world-minimap");
        var tourBtn = root.querySelector("[data-action=tour]");
        var tabs = Array.prototype.slice.call(root.querySelectorAll(".world-tab"));
        var zones = Array.prototype.slice.call(root.querySelectorAll(".zone"));

        root.classList.add("is-live");
        if (reduceMotion && svg && svg.pauseAnimations) svg.pauseAnimations();

        var cam = { x: 0, y: 0, s: 1 };
        var active = null;

        function size() { return { w: viewport.clientWidth, h: viewport.clientHeight }; }
        function fitScale() {
            var v = size();
            // big enough to read a stage card, small enough to see its lanes
            return Math.max(0.5, Math.min(1, v.h / 700, (v.w - 40) / 350));
        }
        var minS = 0.25, maxS = 1.4;

        function clamp() {
            var v = size(), pad = 60;
            var ww = WORLD_W * cam.s, wh = WORLD_H * cam.s;
            cam.x = ww + 2 * pad < v.w ? (v.w - ww) / 2 : Math.min(pad, Math.max(v.w - ww - pad, cam.x));
            cam.y = wh + 2 * pad < v.h ? (v.h - wh) / 2 : Math.min(pad, Math.max(v.h - wh - pad, cam.y));
        }

        function render(animate) {
            clamp();
            canvas.classList.toggle("is-flying", !!animate && !reduceMotion);
            canvas.style.transform = "translate(" + cam.x + "px," + cam.y + "px) scale(" + cam.s + ")";
            var v = size();
            mmView.setAttribute("x", String(-cam.x / cam.s));
            mmView.setAttribute("y", String(-cam.y / cam.s));
            mmView.setAttribute("width", String(v.w / cam.s));
            mmView.setAttribute("height", String(v.h / cam.s));
        }

        function lookAt(wx, wy, s, animate) {
            var v = size();
            if (s) cam.s = Math.max(minS, Math.min(maxS, s));
            cam.x = v.w / 2 - wx * cam.s;
            cam.y = v.h / 2 - wy * cam.s;
            render(animate);
        }

        function setActive(id) {
            active = id;
            tabs.forEach(function (t) {
                var on = t.getAttribute("data-target") === id;
                t.classList.toggle("is-active", on);
                t.setAttribute("aria-pressed", on ? "true" : "false");
            });
            zones.forEach(function (z) { z.classList.toggle("is-active", z.getAttribute("data-zone") === id); });
        }

        function focusZone(id, animate) {
            if (!(id in ZONES)) return;
            setActive(id);
            lookAt(ZONES[id], FOCUS_Y, Math.max(cam.s, fitScale()), animate !== false);
        }

        function zoomBy(f, cx, cy) {
            var v = size();
            if (cx === undefined) { cx = v.w / 2; cy = v.h / 2; }
            var wx = (cx - cam.x) / cam.s, wy = (cy - cam.y) / cam.s;
            cam.s = Math.max(minS, Math.min(maxS, cam.s * f));
            cam.x = cx - wx * cam.s;
            cam.y = cy - wy * cam.s;
            render(false);
        }

        function overview() {
            var v = size();
            setActive(null);
            lookAt(WORLD_W / 2, WORLD_H / 2, Math.min((v.w - 24) / WORLD_W, (v.h - 24) / WORLD_H), true);
        }

        /* ---- guided tour ---- */
        var tourTimer = null, tourStep = 0;
        function setTourUi(on) {
            tourBtn.setAttribute("aria-pressed", on ? "true" : "false");
            tourBtn.querySelector("i").className = on ? "fas fa-pause" : "fas fa-play";
            tourBtn.querySelector("span").textContent = on ? "Pause tour" : "Follow a commit";
        }
        function stopTour() {
            if (tourTimer) clearInterval(tourTimer);
            tourTimer = null;
            setTourUi(false);
        }
        function startTour() {
            stopTour();
            tourStep = active ? (ORDER.indexOf(active) + 1) % ORDER.length : 0;
            focusZone(ORDER[tourStep]);
            tourTimer = setInterval(function () {
                tourStep += 1;
                if (tourStep >= ORDER.length) { stopTour(); return; }
                focusZone(ORDER[tourStep]);
            }, 3600);
            setTourUi(true);
        }
        var userTookOver = false;
        function takeOver() { userTookOver = true; stopTour(); }

        /* ---- buttons ---- */
        tabs.forEach(function (t) {
            t.addEventListener("click", function () { takeOver(); focusZone(t.getAttribute("data-target")); });
        });
        root.querySelector("[data-action=zoom-in]").addEventListener("click", function () { takeOver(); zoomBy(1.25); });
        root.querySelector("[data-action=zoom-out]").addEventListener("click", function () { takeOver(); zoomBy(0.8); });
        root.querySelector("[data-action=reset]").addEventListener("click", function () { takeOver(); overview(); });
        tourBtn.addEventListener("click", function () {
            userTookOver = true;
            if (tourTimer) stopTour(); else startTour();
        });

        /* ---- drag to pan (mouse, pen, horizontal touch) ---- */
        var drag = null;
        viewport.addEventListener("pointerdown", function (e) {
            if (e.button !== 0 || e.target.closest(".world-minimap")) return;
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
        });
        viewport.addEventListener("pointermove", function (e) {
            if (!drag || e.pointerId !== drag.id) return;
            var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) {
                drag.moved = true;
                takeOver();
                viewport.classList.add("is-dragging");
                try { viewport.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            }
            if (drag.moved) {
                cam.x = drag.cx + dx;
                cam.y = drag.cy + dy;
                render(false);
            }
        });
        function endDrag(e) {
            if (!drag || (e && e.pointerId !== drag.id)) return;
            var wasClick = !drag.moved;
            drag = null;
            viewport.classList.remove("is-dragging");
            if (wasClick && e && e.type === "pointerup") {
                var zone = e.target.closest && e.target.closest(".zone");
                if (zone) { takeOver(); focusZone(zone.getAttribute("data-zone")); }
            }
        }
        viewport.addEventListener("pointerup", endDrag);
        viewport.addEventListener("pointercancel", endDrag);

        /* ---- wheel: pinch / ctrl to zoom, horizontal swipe to pan; vertical scroll stays with the page ---- */
        viewport.addEventListener("wheel", function (e) {
            var rect = viewport.getBoundingClientRect();
            if (e.ctrlKey) {
                e.preventDefault();
                takeOver();
                zoomBy(Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top);
            } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                e.preventDefault();
                takeOver();
                cam.x -= e.shiftKey ? e.deltaY : e.deltaX;
                render(false);
            }
        }, { passive: false });

        /* ---- keyboard ---- */
        viewport.addEventListener("keydown", function (e) {
            var step = 120, handled = true;
            switch (e.key) {
                case "ArrowLeft": cam.x += step; render(true); break;
                case "ArrowRight": cam.x -= step; render(true); break;
                case "ArrowUp": cam.y += step; render(true); break;
                case "ArrowDown": cam.y -= step; render(true); break;
                case "+": case "=": zoomBy(1.25); break;
                case "-": case "_": zoomBy(0.8); break;
                case "Home": case "0": overview(); break;
                default: handled = false;
            }
            if (handled) { e.preventDefault(); takeOver(); }
        });

        /* ---- minimap: click to jump ---- */
        minimap.addEventListener("click", function (e) {
            var r = minimap.getBoundingClientRect();
            takeOver();
            setActive(null);
            lookAt((e.clientX - r.left) / r.width * WORLD_W, (e.clientY - r.top) / r.height * WORLD_H, null, true);
        });

        /* ---- start: frame the repo, auto-tour once when first seen ---- */
        focusZone("repo", false);
        window.addEventListener("resize", function () { render(false); });

        if (!reduceMotion && "IntersectionObserver" in window) {
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting && !userTookOver) { startTour(); io.disconnect(); }
                });
            }, { threshold: 0.6 });
            io.observe(viewport);
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        initTerminal();
        initWorld();
    });
})();
