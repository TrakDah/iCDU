// SPDX-License-Identifier: GPL-3.0-or-later
// iCDU (MSFS-CDU): an independent implementation of the sim's <glasscockpit-highlight>, written against the description in
// docs/highlight-interface.md. The file replaces the sim's original (Globally Overriden Base Sim Files) so that iCDU's
// loader for the TriStar at the bottom is included. Contains no code from Asobo.
//
// The picture: a black, semi-transparent overlay with holes where the rectangles are, and a cyan outline around the rectangles'
// union. Holes and outline are made with two SVG masks instead of polygon geometry.
var iCduHighlightSeq = 0;

class Highlight extends HTMLElement {
    static get observedAttributes() { return ["active", "elements", "background-opacity"]; }

    constructor() {
        super();
        this.built = false;
        this.backgroundOpacity = "0.30";
        this.rects = [];
        this.root = document.createElementNS(Avionics.SVG.NS, "svg");
    }

    connectedCallback() { this.tryBuild(); }

    svg(tag, attrs, parent) {
        var el = document.createElementNS(Avionics.SVG.NS, tag);
        for (var k in attrs) diffAndSetAttribute(el, k, String(attrs[k]));
        if (parent) parent.appendChild(el);
        return el;
    }

    // The instrument's position and size; the SVG is built the first time the height is known.
    tryBuild() {
        var box = globalPanelData.daInstruments[0].vPosAndSize;
        this.offsetX = box.x; this.offsetY = box.y; this.width = box.z; this.height = box.w;
        if (this.built || this.height == 0) return;
        this.built = true;
        var id = "icdu-hl-" + (++iCduHighlightSeq), W = this.width, H = this.height;
        diffAndSetAttribute(this.root, "width", W.toFixed(0));
        diffAndSetAttribute(this.root, "height", H.toFixed(0));
        diffAndSetAttribute(this.root, "viewBox", "0 0 " + W + " " + H);
        diffAndSetAttribute(this.root, "display", "none");
        this.appendChild(this.root);
        var defs = this.svg("defs", {}, this.root);
        // The holes: white = overlay visible, black = hole.
        this.holeMask = this.svg("mask", { id: id + "-holes", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, defs);
        this.svg("rect", { x: 0, y: 0, width: W, height: H, fill: "white" }, this.holeMask);
        // The outline: the lines are only visible outside the union shrunk by 3 px (half the line width), so that edges
        // lying inside another rectangle disappear and only the outline of the union remains.
        this.edgeMask = this.svg("mask", { id: id + "-edge", maskUnits: "userSpaceOnUse", x: -10, y: -10, width: W + 20, height: H + 20 }, defs);
        this.svg("rect", { x: -10, y: -10, width: W + 20, height: H + 20, fill: "white" }, this.edgeMask);
        this.background = this.svg("rect", { x: 0, y: 0, width: W, height: H, fill: "black",
            "fill-opacity": this.backgroundOpacity, mask: "url(#" + id + "-holes)" }, this.root);
        var line = { stroke: "#01b0f1", "stroke-width": 6, fill: "none", "stroke-linecap": "square" };
        this.outline = this.svg("g", Object.assign({ mask: "url(#" + id + "-edge)" }, line), this.root);
        // A rectangle lying entirely inside another is framed on its own (as in the original).
        this.inner = this.svg("g", line, this.root);
        this.drawRects();
    }

    // "x1 y1 x2 y2;..." -> rectangles in the instrument's coordinates, widened by 4 px and clipped to the surface.
    parseRects(value) {
        var out = [], W = this.width, H = this.height, ox = this.offsetX, oy = this.offsetY;
        var clamp = function (v, max) { return Math.min(max, Math.max(0, v)); };
        String(value || "").split(";").forEach(function (part) {
            var c = part.split(" ");
            if (c[0] === "") return;
            var x1 = clamp(parseInt(c[0]) - 4 - ox, W), y1 = clamp(parseInt(c[1]) - 4 - oy, H);
            var x2 = clamp(parseInt(c[2]) + 4 - ox, W), y2 = clamp(parseInt(c[3]) + 4 - oy, H);
            out.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });
        });
        return out;
    }

    drawRects() {
        if (!this.built) return;
        var self = this;
        [this.holeMask, this.edgeMask].forEach(function (p) { while (p.childNodes.length > 1) p.removeChild(p.lastChild); });
        [this.outline, this.inner].forEach(function (p) { while (p.firstChild) p.removeChild(p.firstChild); });
        var rects = this.rects;
        var inside = function (a, b) { return a !== b && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h; };
        rects.forEach(function (r) {
            var nested = rects.some(function (o) { return inside(r, o); });
            self.svg("rect", { x: r.x, y: r.y, width: r.w, height: r.h, fill: "black" }, self.holeMask);
            if (nested) { self.svg("rect", { x: r.x, y: r.y, width: r.w, height: r.h }, self.inner); return; }
            if (r.w > 6 && r.h > 6) self.svg("rect", { x: r.x + 3, y: r.y + 3, width: r.w - 6, height: r.h - 6, fill: "black" }, self.edgeMask);
            self.svg("rect", { x: r.x, y: r.y, width: r.w, height: r.h }, self.outline);
        });
    }

    attributeChangedCallback(name, oldValue, newValue) {
        this.tryBuild();
        if (oldValue == newValue) return;
        if (name === "active") {
            var on = newValue == "true";
            diffAndSetAttribute(this.root, "display", on ? "inherit" : "none");
            this.classList.toggle("fade", on);
        } else if (name === "elements") {
            this.rects = this.parseRects(newValue);
            this.drawRects();
        } else if (name === "background-opacity") {
            this.backgroundOpacity = newValue;
            if (this.background) diffAndSetAttribute(this.background, "fill-opacity", newValue);
        }
    }
}
customElements.define("glasscockpit-highlight", Highlight);

// --- MSFS-CDU -------------------------------------------------------------------------------------------
// The TriStar INS/PMS (iniBuilds) does not load dataStorage.js but does load this shared file (fs-base): above is our own
// implementation of the file's interface; below, msfscdu_l1011.js is loaded in the INS/PMS instrument (checked for 60 s). The 787 is
// now loaded via dataStorage.js.
(function () {
  var tries = 0;
  var t = setInterval(function () {
    if (++tries > 30) { clearInterval(t); return; }
    // msfscdu_l1011.js only runs in Index=1, the captain's PMS + INS 1.
    if (!document.querySelector('l1011-ins') || window.__msfscdul1011 >= 3) return;
    clearInterval(t);
    var s = document.createElement('script');
    s.src = '/Pages/VCockpit/Instruments/MSFSDeck/msfscdu_l1011.js';
    document.head.appendChild(s);
  }, 2000);
})();

