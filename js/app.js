// One Cable Car - browser UI. All model text is inserted with textContent
// (through the tiny h() helper); innerHTML is never used. All API calls go
// through js/api.js.

import { chatJson, signedIn } from "./api.js";
import {
    MODEL,
    SLOTS,
    RESIDENTS,
    RESIDENT_BY_ID,
    LOCATIONS,
    LOCATION_BY_ID,
    PUBLIC_LOCATIONS,
    EXAMPLE_RULES,
    TOTAL_WISHES,
    MAX_EMPTY_SLOTS,
} from "./town.js";
import {
    METRIC_DEFS,
    METRIC_KEYS,
    createBaseline,
    normalizeReply,
    validateModelReply,
    planMapFromResidents,
    simulate,
    buildEvents,
    compareMetrics,
    chooseBiggestSurprise,
    formatTimelineText,
    physicalLimitNotice,
    buildPromptMessages,
    orderResidentsByObeys,
} from "./engine.js";
import { DEMO_DAYS, DEMO_NOTE } from "./demo.js";

export const COST_NOTE = "Runs on your own balance; quest credit works.";

const SVG_NS = "http://www.w3.org/2000/svg";
const baseline = createBaseline();

const state = {
    view: "landing", // landing | live | demo | finale
    live: null,
    demo: null,
    finale: null,
    activePlayer: null,
    pendingPlayer: null,
    focusAfterRender: null,
    authed: false,
};

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

function append(node, children) {
    for (const child of children) {
        if (child === null || child === undefined || child === false || child === true) continue;
        if (Array.isArray(child)) {
            append(node, child);
        } else if (child instanceof Node) {
            node.append(child);
        } else {
            node.append(document.createTextNode(String(child)));
        }
    }
    return node;
}

function h(tag, props, ...children) {
    const node = document.createElement(tag);
    if (props) {
        for (const [key, value] of Object.entries(props)) {
            if (value === null || value === undefined || value === false) continue;
            if (key === "class") {
                node.className = value;
            } else if (key === "text") {
                node.textContent = String(value);
            } else if (key === "dataset") {
                for (const [dataKey, dataValue] of Object.entries(value)) node.dataset[dataKey] = dataValue;
            } else if (key === "style") {
                if (typeof value === "string") {
                    node.setAttribute("style", value);
                } else {
                    for (const [styleKey, styleValue] of Object.entries(value)) {
                        if (styleKey.startsWith("--")) node.style.setProperty(styleKey, styleValue);
                        else node.style[styleKey] = styleValue;
                    }
                }
            } else if (key.startsWith("on") && typeof value === "function") {
                node.addEventListener(key.slice(2).toLowerCase(), value);
            } else if (key === "disabled" || key === "hidden" || key === "readOnly" || key === "open") {
                node[key] = Boolean(value);
            } else if (value === true) {
                node.setAttribute(key, "");
            } else {
                node.setAttribute(key, String(value));
            }
        }
    }
    append(node, children);
    return node;
}

function svgEl(tag, props, ...children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (props) {
        for (const [key, value] of Object.entries(props)) {
            if (value === null || value === undefined || value === false) continue;
            if (key === "text") node.textContent = String(value);
            else node.setAttribute(key, String(value));
        }
    }
    for (const child of children) {
        if (child === null || child === undefined || child === false) continue;
        if (Array.isArray(child)) child.forEach((item) => item && node.append(item));
        else if (child instanceof Node) node.append(child);
        else node.append(document.createTextNode(String(child)));
    }
    return node;
}

function token(resident, extraClass = "") {
    return h(
        "span",
        { class: `token ${extraClass}`.trim(), style: { "--token-color": resident.color }, title: resident.fullName },
        h("span", { "aria-hidden": "true", text: resident.initial }),
        h("span", { class: "sr-only", text: resident.name }),
    );
}

function announce(message) {
    const region = document.getElementById("live-region");
    if (!region) return;
    region.textContent = "";
    window.setTimeout(() => {
        region.textContent = message;
    }, 30);
}

function pad2(number) {
    return String(number).padStart(2, "0");
}

function people(count) {
    return `${count} ${count === 1 ? "person" : "people"}`;
}

// ---------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------

function metricValueText(key, value) {
    if (key === "wishesMet") return `${value}/${TOTAL_WISHES}`;
    if (key === "emptySlots") return `${value}/${MAX_EMPTY_SLOTS}`;
    return String(value);
}

function deltaMarkup(item) {
    const arrow = item.direction === "up" ? "▲" : item.direction === "down" ? "▼" : "=";
    const amount = item.delta === 0 ? "no change" : `${item.delta > 0 ? "+" : ""}${item.delta}`;
    return { arrow, amount, className: `delta-${item.direction}` };
}

function heroPosterSvg() {
    const svg = svgEl("svg", {
        viewBox: "0 0 560 340",
        class: "hero-svg",
        role: "img",
        "aria-label":
            "Side view of a mountain. Upper village sits high on the left, Lower village sits low on the right, and one red cable car hangs on the cable between them.",
    });
    svg.append(
        svgEl("rect", { x: 0, y: 0, width: 560, height: 340, fill: "#efe2c7" }),
        svgEl("circle", { cx: 462, cy: 78, r: 56, fill: "#e5cda1" }),
        svgEl("path", {
            d: "M0 128 L560 128 L560 340 L0 340 Z",
            fill: "#e9d8b8",
        }),
        svgEl("path", {
            d: "M0 112 H250 L300 158 L360 236 L402 290 L470 300 H560 V340 H0 Z",
            fill: "#dcc49b",
            stroke: "#13263d",
            "stroke-width": 2.5,
        }),
        svgEl("path", {
            d: "M0 190 H190 L235 226 L290 278 L350 306 H560",
            fill: "none",
            stroke: "#13263d",
            "stroke-opacity": 0.22,
            "stroke-width": 1.5,
        }),
        svgEl("path", {
            d: "M0 232 H130 L185 268 L250 306 H560",
            fill: "none",
            stroke: "#13263d",
            "stroke-opacity": 0.16,
            "stroke-width": 1.5,
        }),
        svgEl("path", {
            d: "M320 196 L388 292 M350 190 L418 286 M380 240 L448 296",
            fill: "none",
            stroke: "#13263d",
            "stroke-opacity": 0.12,
            "stroke-width": 1.5,
        }),
        // Upper village houses (left, high).
        houseSvg(34, 86, 54, 35),
        houseSvg(104, 80, 46, 30),
        houseSvg(164, 90, 40, 26),
        // Lower village houses (right, low).
        houseSvg(430, 272, 46, 28),
        houseSvg(488, 266, 40, 25),
        // Cable and a small support.
        svgEl("line", { x1: 286, y1: 108, x2: 392, y2: 270, stroke: "#13263d", "stroke-width": 2.5 }),
        svgEl("line", { x1: 344, y1: 181, x2: 344, y2: 238, stroke: "#13263d", "stroke-width": 3 }),
        svgEl("line", { x1: 332, y1: 238, x2: 356, y2: 238, stroke: "#13263d", "stroke-width": 3 }),
        // One red car.
        svgEl(
            "g",
            { transform: "translate(323 177)" },
            svgEl("line", { x1: 0, y1: -5, x2: 0, y2: 8, stroke: "#13263d", "stroke-width": 2.5 }),
            svgEl("rect", {
                x: -26,
                y: 8,
                width: 52,
                height: 30,
                rx: 3,
                fill: "#bd2b22",
                stroke: "#13263d",
                "stroke-width": 2.5,
            }),
            svgEl("rect", { x: -19, y: 14, width: 12, height: 10, fill: "#fff8ea" }),
            svgEl("rect", { x: -3, y: 14, width: 12, height: 10, fill: "#fff8ea" }),
            svgEl("rect", { x: 13, y: 14, width: 8, height: 10, fill: "#fff8ea" }),
        ),
        svgEl("text", {
            x: 22,
            y: 48,
            fill: "#13263d",
            "font-family": "Helvetica, Arial, sans-serif",
            "font-size": 13,
            "font-weight": 700,
            "letter-spacing": 1.5,
            text: "UPPER VILLAGE",
        }),
        svgEl("text", {
            x: 392,
            y: 324,
            fill: "#13263d",
            "font-family": "Helvetica, Arial, sans-serif",
            "font-size": 13,
            "font-weight": 700,
            "letter-spacing": 1.5,
            text: "LOWER VILLAGE",
        }),
    );
    return svg;
}

function houseSvg(x, y, width, height) {
    return svgEl(
        "g",
        null,
        svgEl("rect", { x, y, width, height, fill: "#f5ecd8", stroke: "#13263d", "stroke-width": 2 }),
        svgEl("path", {
            d: `M${x - 5} ${y} L${x + width / 2} ${y - height * 0.7} L${x + width + 5} ${y} Z`,
            fill: "#13263d",
        }),
        svgEl("rect", { x: x + width * 0.4, y: y + height * 0.42, width: width * 0.2, height: height * 0.58, fill: "#13263d" }),
    );
}

// ---------------------------------------------------------------------------
// Timeline (finale and demo)
// ---------------------------------------------------------------------------

function buildTimeline(history, highlightDay = null) {
    const base = history[0];
    const baseMetrics = base.metrics;
    const baseList = h(
        "ul",
        { class: "timeline-baseline-list" },
        METRIC_KEYS.map((key) =>
            h(
                "li",
                null,
                h("span", { class: "tl-label", text: METRIC_DEFS[key].label }),
                h("strong", { text: metricValueText(key, baseMetrics[key]) }),
            ),
        ),
    );

    const columns = history.slice(1).map((record, index) => {
        const previous = history[index];
        const comparisons = compareMetrics(previous.metrics, record.metrics);
        const deltaLabel = record.day === 1 ? "vs ordinary day" : "vs yesterday";
        const metricRows = comparisons.map((item) => {
            const mark = deltaMarkup(item);
            return h(
                "div",
                { class: "tl-metric" },
                h("dt", { class: "tl-label", text: METRIC_DEFS[item.key].label }),
                h(
                    "dd",
                    null,
                    h("strong", { text: metricValueText(item.key, item.value) }),
                    h(
                        "span",
                        { class: `tl-delta ${mark.className}`, title: `${mark.amount} ${deltaLabel}` },
                        h("span", { "aria-hidden": "true", text: mark.arrow }),
                        ` ${mark.amount}`,
                    ),
                ),
            );
        });
        return h(
            "li",
            { class: `timeline-day${highlightDay === record.day ? " is-surprise" : ""}` },
            h(
                "div",
                { class: "tl-top" },
                h("span", { class: "tl-day", text: `DAY ${record.day}` }),
                h("span", { class: "tl-vs", text: deltaLabel }),
                highlightDay === record.day ? h("span", { class: "tl-badge", text: "BIGGEST SURPRISE" }) : null,
            ),
            h("h3", { class: "tl-rule", text: record.rule || "No rule today" }),
            record.reading ? h("p", { class: "tl-reading", text: `“${record.reading}”` }) : null,
            h("dl", { class: "tl-metrics" }, metricRows),
        );
    });

    return h(
        "section",
        { class: "timeline-section", "aria-labelledby": "timeline-heading" },
        h(
            "div",
            { class: "section-head" },
            h("h2", { id: "timeline-heading", text: "Five rules, five days, one timetable" }),
            h("p", { class: "section-note", text: "Each day shows its six counted numbers and the change from the day before. No score is added." }),
        ),
        h(
            "div",
            { class: "timeline-baseline" },
            h(
                "div",
                { class: "timeline-baseline-head" },
                h("span", { class: "tl-day", text: "ORDINARY DAY" }),
                h("p", { text: "The hand-written usual day before any rule. No model request. This is the starting point." }),
            ),
            baseList,
        ),
        h("ol", { class: "timeline-grid" }, columns),
    );
}

// ---------------------------------------------------------------------------
// Copy result
// ---------------------------------------------------------------------------

async function copyToClipboard(text) {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Fall through to the older copy path.
    }
    try {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        area.style.top = "0";
        document.body.append(area);
        area.select();
        const ok = document.execCommand("copy");
        area.remove();
        return ok;
    } catch {
        return false;
    }
}

async function handleCopy(days, statusId) {
    const button = document.getElementById("copy-result");
    const status = document.getElementById(statusId);
    const text = formatTimelineText(days);
    if (button) button.disabled = true;
    const ok = await copyToClipboard(text);
    if (button) button.disabled = false;
    if (status) {
        status.textContent = ok
            ? "Copied the five-day result as plain text."
            : "Copy was blocked here. The text box below is ready: select it and copy.";
        if (!ok) {
            const holder = status.parentElement;
            let area = document.getElementById("copy-fallback");
            if (!area) {
                area = h("textarea", {
                    id: "copy-fallback",
                    class: "copy-fallback",
                    readonly: true,
                    rows: 9,
                    "aria-label": "Five-day result as plain text",
                });
                holder.append(area);
            }
            area.value = text;
            area.focus();
            area.select();
        }
        announce(status.textContent);
    }
}

// ---------------------------------------------------------------------------
// Landing view
// ---------------------------------------------------------------------------

function renderLandingView() {
    const authed = signedIn();
    state.authed = authed;
    const ctaText = authed ? "Start with a rule" : "Connect at the top right to play live";

    return h(
        "section",
        { class: "hero", "aria-labelledby": "hero-title" },
        h(
            "div",
            { class: "hero-copy" },
            h("p", { class: "kicker", text: "TIMETABLE NO. 1 · UPPER ⇄ LOWER" }),
            h(
                "h1",
                { id: "hero-title", class: "hero-title" },
                h("span", { text: "ONE RULE." }),
                h("span", { text: "EIGHT NEIGHBOURS." }),
                h("span", { class: "title-red", text: "ONE CAR." }),
            ),
            h(
                "p",
                { class: "lead" },
                "You write one rule for a mountain village. Eight residents plan their day around it — or around the loophole. One red cable car carries four at a time, and the code counts what really happens.",
            ),
            h(
                "div",
                { class: "hero-actions" },
                h("button", {
                    id: "start-live",
                    class: "btn btn-primary",
                    type: "button",
                    disabled: !authed,
                    "aria-describedby": "landing-cost-note",
                    text: ctaText,
                    onClick: startLive,
                }),
                h("button", {
                    id: "see-example",
                    class: "btn btn-secondary",
                    type: "button",
                    text: "See an example",
                    onClick: openDemo,
                }),
            ),
            h(
                "p",
                { id: "landing-cost-note", class: "cost-note" },
                h("span", { class: "cost-rule", text: "COST" }),
                " ",
                COST_NOTE,
            ),
            h(
                "ol",
                { class: "hero-steps" },
                h("li", null, h("strong", { text: "01" }), h("span", { text: "Write one short rule." })),
                h("li", null, h("strong", { text: "02" }), h("span", { text: "The model plans all eight days." })),
                h("li", null, h("strong", { text: "03" }), h("span", { text: "The car and the code count the day." })),
            ),
        ),
        h(
            "div",
            { class: "hero-visual", "aria-label": "Poster preview" },
            h(
                "div",
                { class: "poster" },
                h(
                    "div",
                    { class: "poster-top" },
                    h("span", { class: "poster-route" }, h("span", { class: "route-square", text: "1" }), " MOUNTAIN LINE"),
                    h("span", { class: "poster-small", text: "UPPER ⇄ LOWER" }),
                ),
                heroPosterSvg(),
                h(
                    "div",
                    { class: "poster-times" },
                    h(
                        "div",
                        { class: "poster-clock" },
                        h("span", { class: "clock-big", text: "07:00" }),
                        h("span", { class: "clock-dash", text: "—" }),
                        h("span", { class: "clock-big", text: "19:00" }),
                    ),
                    h("p", { text: "Six hours. Five round trips. Four seats up, four seats down." }),
                ),
                h("div", { class: "poster-strip" }, "8 residents · 5 days · 1 rule at a time"),
            ),
        ),
    );
}

// ---------------------------------------------------------------------------
// Day result view
// ---------------------------------------------------------------------------

function buildMetricList(record, previous, prevLabel) {
    const comparisons = compareMetrics(previous?.metrics, record.metrics);
    const tiles = comparisons.map((item) => {
        const def = METRIC_DEFS[item.key];
        let delta;
        if (!prevLabel) {
            delta = h("dd", { class: "metric-delta delta-same", text: "starting point" });
        } else {
            const mark = deltaMarkup(item);
            delta = h(
                "dd",
                { class: `metric-delta ${mark.className}` },
                h("span", { "aria-hidden": "true", text: mark.arrow }),
                ` ${mark.amount} vs ${prevLabel}`,
            );
        }
        return h(
            "div",
            { class: `metric-tile metric-${item.key}` },
            h(
                "dt",
                { class: "metric-label" },
                h("span", { class: "metric-name", text: def.label }),
                h("span", { class: "metric-hint", text: def.hint }),
            ),
            h(
                "dd",
                { class: "metric-value" },
                String(item.value),
                item.key === "wishesMet" ? h("span", { class: "metric-of", text: `/${TOTAL_WISHES}` }) : null,
                item.key === "emptySlots" ? h("span", { class: "metric-of", text: `/${MAX_EMPTY_SLOTS}` }) : null,
            ),
            delta,
        );
    });
    return h("dl", { class: "metrics-grid" }, tiles);
}

function obeysBadge(obeys) {
    if (obeys === "no") {
        return h("span", { class: "badge badge-no", text: "broke the rule · no" });
    }
    if (obeys === "technically") {
        return h("span", { class: "badge badge-technically", text: "bent the rule · technically" });
    }
    if (obeys === "yes") {
        return h("span", { class: "badge badge-yes", text: "kept the rule · yes" });
    }
    return null;
}

function buildResidentCard(record, resident) {
    const entry = record.residents.find((item) => item.id === resident.id) || {
        id: resident.id,
        plan: resident.usualDay,
        obeys: null,
        says: "",
    };
    const wish = record.sim.wishesByResident[resident.id];
    const card = h(
        "li",
        {
            class: `resident-card${entry.obeys ? ` resident-${entry.obeys}` : ""}`,
            style: { "--person-color": resident.color },
        },
        h(
            "div",
            { class: "resident-head" },
            token(resident, "token-large"),
            h(
                "div",
                { class: "resident-id" },
                h("strong", { class: "resident-name", text: resident.name }),
                h("span", { class: "resident-role", text: resident.role }),
            ),
            obeysBadge(entry.obeys),
        ),
    );

    if (record.isBaseline) {
        card.append(
            h("p", { class: "speech-empty", text: "The ordinary day has no lines. It is the hand-written starting point." }),
        );
    } else if (entry.says) {
        card.append(h("blockquote", { class: "speech", text: `“${entry.says}”` }));
    } else if (entry.obeys === null) {
        card.append(h("p", { class: "speech-empty", text: "No answer came for this resident, so they kept their usual day." }));
    } else {
        card.append(h("p", { class: "speech-empty", text: "No words today." }));
    }

    const wishes = resident.wishes.map((wishItem) => {
        const met = wish.met.some((item) => item.id === wishItem.id);
        return h(
            "li",
            { class: `wish ${met ? "is-met" : "is-missed"}` },
            h("span", { class: "wish-mark", text: met ? "MET" : "MISSED" }),
            h("span", { text: wishItem.text }),
        );
    });
    card.append(
        h(
            "div",
            { class: "wish-box" },
            h("p", { class: "wish-summary", text: `Wishes met: ${wish.metCount} of ${wish.total}` }),
            h("ul", { class: "wish-list" }, wishes),
        ),
    );
    return card;
}

function buildDayResult(context) {
    const { record, previous = null, prevLabel = null, mode = "live" } = context;
    const isBaseline = Boolean(record.isBaseline);
    const kicker = isBaseline
        ? "STARTING POINT · NO MODEL REQUEST"
        : mode === "demo"
          ? "HAND-WRITTEN EXAMPLE"
          : mode === "finale"
            ? "REPLAY FROM THE FIVE DAYS"
            : "LIVE RESULT";

    const dayHead = h(
        "header",
        { class: "day-head" },
        h(
            "div",
            { class: `day-stamp${isBaseline ? " is-baseline" : ""}`, "aria-hidden": "true" },
            h("span", { class: "stamp-kicker", text: isBaseline ? "BASE" : "DAY" }),
            h("span", { class: "stamp-number", text: isBaseline ? "00" : pad2(record.day) }),
            h("span", { class: "stamp-foot", text: "07–19" }),
        ),
        h(
            "div",
            { class: "day-title" },
            h("p", { class: "day-kicker", text: kicker }),
            h(
                "h2",
                { id: "day-heading", tabindex: "-1" },
                isBaseline ? "An ordinary day" : `Day ${record.day}`,
            ),
            h(
                "p",
                { class: "rule-quote" },
                isBaseline
                    ? "No rule. Eight hand-written usual days set the baseline. No model was asked."
                    : record.rule
                      ? `Rule: “${record.rule}”`
                      : "No rule today. Each resident chose freely.",
            ),
            record.reading
                ? h(
                      "p",
                      { class: "reading" },
                      h("span", { class: "reading-label", text: "HOW THEY READ IT" }),
                      " ",
                      record.reading,
                  )
                : null,
        ),
    );

    const mapSection = h(
        "section",
        { class: "map-section", "aria-labelledby": "map-heading" },
        h(
            "div",
            { class: "section-head" },
            h("h3", { id: "map-heading", text: "On the mountainside" }),
            h("p", { class: "section-note", text: "Play the day, step one frame at a time, or jump to an hour. The car really climbs and returns." }),
        ),
        h("div", { class: "map-player", id: "map-player" }),
    );

    const metricsSection = h(
        "section",
        { class: "metrics-section", "aria-labelledby": "metrics-heading" },
        h(
            "div",
            { class: "section-head" },
            h("h3", { id: "metrics-heading", text: "Counted by code" }),
            h("p", { class: "section-note", text: "No score and no judgement. These are the numbers the day produced." }),
        ),
        buildMetricList(record, previous, prevLabel),
    );

    const eventsSection = h(
        "section",
        { class: "events-section", "aria-labelledby": "events-heading" },
        h(
            "div",
            { class: "section-head" },
            h("h3", { id: "events-heading", text: "What happened" }),
            h("p", { class: "section-note", text: "The day's biggest moments, chosen and written by the code from counted values, not by the model." }),
        ),
        h(
            "ol",
            { class: "events-list" },
            record.events.map((event) => h("li", { text: event })),
        ),
    );

    const residentsSection = h(
        "section",
        { class: "residents-section", "aria-labelledby": "residents-heading" },
        h(
            "div",
            { class: "section-head" },
            h("h3", { id: "residents-heading", text: isBaseline ? "The eight residents" : "What they said" }),
            h(
                "p",
                { class: "section-note", text: "Lines are the residents' words. Rule-breakers and rule-benders come first. Wishes count only where the person actually arrived." },
            ),
        ),
        h(
            "ul",
            { class: "residents-grid" },
            orderResidentsByObeys(record.residents).map((resident) => buildResidentCard(record, resident)),
        ),
    );

    return h(
        "article",
        { class: "day-result", "aria-labelledby": "day-heading" },
        dayHead,
        eventsSection,
        mapSection,
        metricsSection,
        residentsSection,
    );
}

// ---------------------------------------------------------------------------
// Map player
// ---------------------------------------------------------------------------

class MapPlayer {
    constructor(container, record, disabled) {
        this.container = container;
        this.record = record;
        this.sim = record.sim;
        this.disabled = Boolean(disabled);
        this.totalFrames = this.sim.slots.length * 2 - 1; // 11 frames for six hours
        this.baseFrameMs = 1650;
        this.speeds = [1, 2, 4];
        this.speed = 1;
        this.frame = 0;
        this.playing = false;
        this.timer = null;
        this.lastSlot = -1;
        this.reduced =
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.resizeHandler = () => this.setCarPosition(true);
        this.placeCards = new Map();
    }

    init() {
        this.buildDom();
        this.container.replaceChildren(this.root);
        if (this.reduced) {
            // Reduced motion: skip the playback and show the last hour, 19:00.
            this.frame = this.totalFrames - 1;
        }
        this.updateFrame(true);
        window.requestAnimationFrame(() => this.setCarPosition(true));
        window.addEventListener("resize", this.resizeHandler);
        if (typeof ResizeObserver === "function") {
            this.resizeObserver = new ResizeObserver(() => this.setCarPosition(true));
            this.resizeObserver.observe(this.stage);
        }
        // A finished day plays itself from 7:00 and stops at 19:00.
        if (!this.reduced && !this.disabled) {
            this.playing = true;
            this.updateControls();
            this.startTimer();
        }
    }

    destroy() {
        this.stopTimer();
        window.removeEventListener("resize", this.resizeHandler);
        if (this.resizeObserver) this.resizeObserver.disconnect();
    }

    buildSceneSvg() {
        const svg = svgEl("svg", {
            class: "map-scene",
            "aria-hidden": "true",
            viewBox: "0 0 1000 460",
            preserveAspectRatio: "none",
        });
        svg.append(
            svgEl("rect", { x: 0, y: 0, width: 1000, height: 460, fill: "#efe2c7" }),
            svgEl("circle", { cx: 842, cy: 100, r: 62, fill: "#e5cda1" }),
            svgEl("path", {
                d: "M0 140 L150 84 L252 126 L360 102 L486 186 L568 222 L650 314 L736 372 L854 414 L1000 426 L1000 460 L0 460 Z",
                fill: "#dfcaa5",
                opacity: 0.72,
            }),
            svgEl("path", {
                d: "M0 270 L128 228 L244 260 L376 218 L500 290 L622 336 L760 384 L922 430 L1000 440 L1000 460 L0 460 Z",
                fill: "#d3b98e",
                opacity: 0.46,
            }),
        );
        const contourPaths = [
            "M0 178 H212 L262 212 L316 262 L386 300 L470 332 H1000",
            "M0 220 H166 L218 250 L280 296 L360 334 H1000",
            "M0 316 H86 L144 344 L208 382 L292 412 H1000",
            "M360 150 L440 190 L520 232 L604 292 L678 346 H1000",
            "M540 202 L620 244 L704 300 L770 360 L846 404 H1000",
        ];
        for (const d of contourPaths) {
            svg.append(
                svgEl("path", {
                    d,
                    fill: "none",
                    stroke: "#13263d",
                    "stroke-opacity": 0.16,
                    "stroke-width": 1.6,
                }),
            );
        }
        // A few small conifers in the open corners.
        for (const [x, y, size] of [
            [42, 424, 1],
            [106, 432, 0.8],
            [932, 108, 0.9],
            [968, 126, 0.7],
        ]) {
            svg.append(
                svgEl(
                    "g",
                    { transform: `translate(${x} ${y}) scale(${size})`, opacity: 0.55 },
                    svgEl("path", { d: "M0 -30 L-12 -6 H-5 L-15 10 H15 L5 -6 H12 Z", fill: "#13263d" }),
                    svgEl("rect", { x: -2, y: 10, width: 4, height: 8, fill: "#13263d" }),
                ),
            );
        }
        return svg;
    }

    buildTerrace(village) {
        const shared = PUBLIC_LOCATIONS.filter((place) => place.village === village);
        const homes = LOCATIONS.filter((place) => place.village === village && place.kind === "home");
        const places = [...shared, ...homes];
        const grid = h("div", { class: "terrace-grid" });
        for (const place of places) {
            const isSchool = place.id === "school";
            const card = h("div", {
                class: `place is-${place.kind}${isSchool ? " place-school" : ""}`,
                dataset: { loc: place.id },
            });
            this.placeCards.set(place.id, card);
            grid.append(card);
        }
        return h(
            "div",
            { class: `terrace ${village}` },
            h("div", { class: "terrace-tag" }, h("span", { text: `${village.toUpperCase()} VILLAGE` }), h("span", { class: "terrace-line" })),
            grid,
        );
    }

    buildDom() {
        this.scene = this.buildSceneSvg();
        this.cableLine = svgEl("line", { x1: "0", y1: "0", x2: "0", y2: "0" });
        this.cableSvg = svgEl("svg", { class: "cable-svg", "aria-hidden": "true" }, this.cableLine);
        this.upperTerrace = this.buildTerrace("upper");
        this.lowerTerrace = this.buildTerrace("lower");

        this.stationUpper = h(
            "div",
            { class: "station upper", id: "station-upper" },
            h("span", { class: "station-village", text: "UPPER" }),
            h("span", { class: "station-word", text: "STATION" }),
        );
        this.stationLower = h(
            "div",
            { class: "station lower", id: "station-lower" },
            h("span", { class: "station-village", text: "LOWER" }),
            h("span", { class: "station-word", text: "STATION" }),
        );
        this.queueUp = h("div", {
            class: "queue q-up",
            id: "queue-up",
            role: "group",
            "aria-label": "Up queue at Lower station",
        });
        this.queueDown = h("div", {
            class: "queue q-down",
            id: "queue-down",
            role: "group",
            "aria-label": "Down queue at Upper station",
        });

        this.carRiders = h("div", { class: "car-riders" });
        this.carTag = h("span", { class: "car-tag", text: "PARKED" });
        this.car = h(
            "div",
            { class: "cable-car", id: "cable-car", "aria-hidden": "true" },
            h("span", { class: "car-hanger" }),
            h("div", { class: "car-body" }, this.carRiders),
            this.carTag,
        );

        this.stage = h("div", { class: "map-stage", id: "map-stage" });
        append(this.stage, [
            this.scene,
            this.cableSvg,
            this.upperTerrace,
            this.queueDown,
            this.stationUpper,
            this.stationLower,
            this.queueUp,
            this.lowerTerrace,
            this.car,
        ]);

        this.timeEl = h("span", { class: "map-time", id: "map-time" });
        this.phaseEl = h("span", { class: "map-phase", id: "map-phase" });
        this.countsEl = h("div", { class: "map-counts", id: "map-counts" });
        this.bar = h(
            "div",
            { class: "map-bar" },
            h("div", { class: "map-when" }, this.timeEl, this.phaseEl),
            this.countsEl,
        );

        this.turnawayStrip = h("div", { class: "turnaway-strip", id: "turnaway-strip" });

        this.playBtn = h("button", {
            class: "btn-map btn-map-play",
            type: "button",
            text: "Play",
            onClick: () => this.togglePlay(),
        });
        this.prevBtn = h("button", {
            class: "btn-map",
            type: "button",
            text: "Back",
            "aria-label": "Back one frame",
            onClick: () => this.stepFrame(-1),
        });
        this.stepBtn = h("button", {
            class: "btn-map",
            type: "button",
            text: "Step",
            "aria-label": "Step forward one frame",
            onClick: () => this.stepFrame(1),
        });
        this.speedBtn = h("button", {
            class: "btn-map",
            type: "button",
            text: "Speed 1×",
            "aria-label": "Change playback speed",
            onClick: () => this.cycleSpeed(),
        });
        this.timeButtons = SLOTS.map((slot, index) =>
            h("button", {
                class: "time-chip",
                type: "button",
                text: slot.time,
                "aria-label": `Jump to ${slot.time}`,
                onClick: () => this.jumpToSlot(index),
            }),
        );
        this.controls = h(
            "div",
            { class: "map-controls", role: "group", "aria-label": "Map playback" },
            h("div", { class: "transport" }, this.playBtn, this.prevBtn, this.stepBtn, this.speedBtn),
            h("div", { class: "time-rail", role: "group", "aria-label": "Hours of the day" }, this.timeButtons),
        );

        const legend = h(
            "ul",
            { class: "token-legend", "aria-label": "Resident colours and initials" },
            RESIDENTS.map((resident) =>
                h("li", null, token(resident), h("span", { text: resident.name })),
            ),
        );

        this.root = h(
            "div",
            { class: "map-frame" },
            this.bar,
            this.stage,
            this.turnawayStrip,
            this.controls,
            legend,
        );
    }

    setDisabled(disabled) {
        this.disabled = Boolean(disabled);
        this.updateControls();
    }

    updateFrame(initial = false) {
        const frame = this.frame;
        const slotIndex = Math.floor(frame / 2);
        const odd = frame % 2 === 1;
        const transition = odd ? this.sim.transitions[Math.floor(frame / 2)] : null;
        const slot = this.sim.slots[slotIndex];

        if (slotIndex !== this.lastSlot) {
            this.updatePlaces(slot);
            this.lastSlot = slotIndex;
        }
        this.updateBar(frame, odd, slotIndex, transition, slot);
        this.updateQueues(transition);
        this.updateTurnaways(frame, odd, slotIndex, transition);
        this.updateCar(odd, transition);
        this.updateControls();
        if (!initial) this.setCarPosition(false);
    }

    updatePlaces(slot) {
        for (const place of LOCATIONS) {
            const card = this.placeCards.get(place.id);
            if (!card) continue;
            const ids = slot.byLocation[place.id];
            const count = ids.length;
            const isPublic = place.kind === "public";
            const isEmpty = count === 0;
            const isFull = count >= place.capacity;
            card.classList.toggle("is-empty", isPublic && isEmpty);
            card.classList.toggle("is-full", isFull);
            const label = `${place.name}, ${place.village} village, ${count} of ${place.capacity}${isPublic && isEmpty ? ", empty" : isFull ? ", full" : ""}${count ? `: ${ids.map((id) => RESIDENT_BY_ID[id].name).join(", ")}` : ""}`;
            card.setAttribute("aria-label", label);
            const stateText = isPublic ? (isEmpty ? "EMPTY" : isFull ? "FULL" : "") : "";
            const children = [
                h(
                    "div",
                    { class: "place-head" },
                    h("span", {
                        class: "place-name",
                        title: place.name,
                        text: isPublic ? place.name : place.shortName,
                    }),
                    h("span", { class: "place-cap", text: `${count}/${place.capacity}` }),
                ),
                h("div", { class: "place-tokens" }, ids.map((id) => token(RESIDENT_BY_ID[id]))),
            ];
            if (isPublic && stateText) {
                children.push(h("span", { class: "place-state", text: stateText }));
            }
            card.replaceChildren(...children);
        }
    }

    updateBar(frame, odd, slotIndex, transition, slot) {
        if (odd) {
            this.timeEl.textContent = `${transition.fromTime} → ${transition.toTime}`;
            this.phaseEl.textContent = "Cable moving";
            const upLeft = transition.missedByDirection.up.length;
            const downLeft = transition.missedByDirection.down.length;
            const upBoard = transition.upQueue.filter((item) => item.boarded).length;
            const downBoard = transition.downQueue.filter((item) => item.boarded).length;
            this.countsEl.replaceChildren(
                h("span", { class: "map-chip", text: `UP · ${transition.upQueue.length} wanted · ${upBoard} seats · ${upLeft} left` }),
                h("span", { class: "map-chip", text: `DOWN · ${transition.downQueue.length} wanted · ${downBoard} seats · ${downLeft} left` }),
            );
        } else {
            this.timeEl.textContent = slot.time;
            this.phaseEl.textContent = frame === 0 ? "All at home" : frame === this.totalFrames - 1 ? "Last hour" : "Settled hour";
            const largest = Math.max(...Object.values(slot.occupancy));
            this.countsEl.replaceChildren(
                h("span", { class: "map-chip", text: `${slot.emptyPublic.length} of 5 shared places empty` }),
                h("span", { class: "map-chip", text: `Largest crowd ${largest}` }),
            );
        }
    }

    renderQueuePanel(panel, queue, title, direction) {
        const titleRow = h(
            "div",
            { class: "queue-title" },
            h("span", { text: title }),
            h("span", { class: "queue-count", text: `${queue.length} wanting · ${Math.min(queue.length, 4)} seats` }),
        );
        if (this.disabled && !queue.length) {
            panel.replaceChildren(titleRow, h("p", { class: "queue-none", text: "No queue while the request runs." }));
            return;
        }
        if (!queue.length) {
            panel.replaceChildren(titleRow, h("p", { class: "queue-none", text: "Nobody wants this direction." }));
            return;
        }
        const list = h(
            "ul",
            { class: "queue-list" },
            queue.map((item) => {
                let status = "waits";
                let statusClass = "is-waiting";
                if (item.boarded) {
                    if (item.turnedAway) {
                        status = "turned away";
                        statusClass = "is-turned";
                    } else {
                        status = direction === "up" ? "rides up" : "rides down";
                        statusClass = "is-boarded";
                    }
                }
                return h(
                    "li",
                    { class: `queue-person ${statusClass}` },
                    token(RESIDENT_BY_ID[item.id]),
                    h("span", { class: "qp-name", text: item.name }),
                    h("span", { class: "qp-status", text: status }),
                );
            }),
        );
        panel.replaceChildren(titleRow, list);
    }

    updateQueues(transition) {
        if (!transition) {
            this.renderParkedQueue(this.queueUp, "UP FROM LOWER");
            this.renderParkedQueue(this.queueDown, "DOWN FROM UPPER");
            return;
        }
        this.renderQueuePanel(this.queueUp, transition.upQueue, "UP FROM LOWER", "up");
        this.renderQueuePanel(this.queueDown, transition.downQueue, "DOWN FROM UPPER", "down");
    }

    renderParkedQueue(panel, title) {
        panel.replaceChildren(
            h("div", { class: "queue-title" }, h("span", { text: title })),
            h("p", { class: "queue-none", text: this.disabled ? "Car parked." : "Car parked. Queues form at the next move." }),
        );
    }

    updateTurnaways(frame, odd, slotIndex, transition) {
        const strip = this.turnawayStrip;
        let hot = false;
        const nodes = [];
        if (odd && transition) {
            const turned = transition.turnedAway;
            if (turned.length > 0) {
                hot = true;
                nodes.push(h("span", { class: "turnaway-label", text: "TURNED BACK AT A FULL DOOR" }));
                for (const item of turned) {
                    nodes.push(
                        h(
                            "span",
                            { class: "turnaway-person" },
                            token(RESIDENT_BY_ID[item.id]),
                            h("span", { text: `${item.name} — ${item.destName} was full` }),
                        ),
                    );
                }
            } else {
                nodes.push(h("span", { class: "turnaway-ok", text: `Cable moving ${transition.fromTime} → ${transition.toTime}. Nobody is turned away at a full door.` }));
            }
        } else if (frame === 0) {
            nodes.push(h("span", { class: "turnaway-ok", text: "7:00. All eight residents start at home." }));
        } else {
            const settled = this.sim.slots[slotIndex];
            const past = this.sim.transitions[slotIndex - 1];
            if (past && past.turnedAway.length > 0) {
                hot = true;
                nodes.push(h("span", { class: "turnaway-label", text: `SETTLED AT ${settled.time} · TURNED BACK` }));
                for (const item of past.turnedAway) {
                    nodes.push(
                        h(
                            "span",
                            { class: "turnaway-person" },
                            token(RESIDENT_BY_ID[item.id]),
                            h("span", { text: `${item.name} — ${item.destName} was full` }),
                        ),
                    );
                }
            } else {
                nodes.push(h("span", { class: "turnaway-ok", text: `Settled at ${settled.time}. Nobody was turned away in that move.` }));
            }
        }
        strip.classList.toggle("has-turnaways", hot);
        strip.replaceChildren(...nodes);
    }

    updateCar(odd, transition) {
        if (odd && transition) {
            const riders = transition.upQueue.filter((item) => item.boarded);
            if (riders.length > 0) {
                this.carRiders.replaceChildren(
                    ...riders.map((item) => token(RESIDENT_BY_ID[item.id], "token-car")),
                );
            } else {
                this.carRiders.replaceChildren(...Array.from({ length: 4 }, () => h("span", { class: "car-window" })));
            }
            this.carTag.textContent = riders.length > 0 ? `UP · ${riders.length}` : "UP · EMPTY";
        } else {
            this.carRiders.replaceChildren(...Array.from({ length: 4 }, () => h("span", { class: "car-window" })));
            this.carTag.textContent = odd ? "UP · EMPTY" : "PARKED";
        }
    }

    updateControls() {
        if (!this.playBtn) return;
        const slotIndex = Math.floor(this.frame / 2);
        this.playBtn.textContent = this.playing ? "Pause" : "Play";
        this.playBtn.setAttribute("aria-label", this.playing ? "Pause playback" : "Play the day");
        this.playBtn.disabled = this.disabled;
        this.prevBtn.disabled = this.disabled;
        this.stepBtn.disabled = this.disabled;
        this.speedBtn.disabled = this.disabled;
        this.speedBtn.textContent = `Speed ${this.speed}×`;
        this.timeButtons.forEach((button, index) => {
            button.disabled = this.disabled;
            button.setAttribute("aria-pressed", String(index === slotIndex));
            button.classList.toggle("is-current", index === slotIndex);
        });
    }

    setCarPosition(instant) {
        if (!this.stage || !this.stationUpper || !this.stationLower) return;
        const stageRect = this.stage.getBoundingClientRect();
        const upperRect = this.stationUpper.getBoundingClientRect();
        const lowerRect = this.stationLower.getBoundingClientRect();
        if (stageRect.width === 0 || upperRect.width === 0 || lowerRect.width === 0) return;
        // The car hangs from the bottom-centre of each station sign.
        const ux = upperRect.left + upperRect.width / 2 - stageRect.left;
        const uy = upperRect.bottom - 2 - stageRect.top;
        const lx = lowerRect.left + lowerRect.width / 2 - stageRect.left;
        const ly = lowerRect.bottom - 2 - stageRect.top;
        this.cableLine.setAttribute("x1", ux.toFixed(1));
        this.cableLine.setAttribute("y1", uy.toFixed(1));
        this.cableLine.setAttribute("x2", lx.toFixed(1));
        this.cableLine.setAttribute("y2", ly.toFixed(1));

        const odd = this.frame % 2 === 1;
        const x = odd ? ux : lx;
        const y = odd ? uy : ly;
        if (instant) this.car.classList.remove("is-ready");
        this.car.style.setProperty("--car-x", `${x.toFixed(1)}px`);
        this.car.style.setProperty("--car-y", `${y.toFixed(1)}px`);
        if (instant) {
            void this.car.offsetWidth;
            if (!this.reduced) {
                this.car.style.transitionDuration = `${Math.round(650 / this.speed)}ms`;
                this.car.classList.add("is-ready");
            }
        }
    }

    togglePlay() {
        if (this.disabled) return;
        this.playing = !this.playing;
        if (this.playing) {
            if (this.frame >= this.totalFrames - 1) {
                this.frame = 0;
                this.updateFrame();
                this.setCarPosition(true);
            }
            this.startTimer();
        } else {
            this.stopTimer();
        }
        this.updateControls();
    }

    startTimer() {
        this.stopTimer();
        const delay = Math.round(this.baseFrameMs / this.speed);
        this.timer = window.setInterval(() => {
            if (this.frame >= this.totalFrames - 1) {
                this.finishPlayback();
                return;
            }
            this.frame += 1;
            this.updateFrame();
            if (this.frame >= this.totalFrames - 1) this.finishPlayback();
        }, delay);
    }

    finishPlayback() {
        this.stopTimer();
        this.playing = false;
        this.frame = this.totalFrames - 1;
        this.updateFrame();
        this.setCarPosition(true);
        this.updateControls();
    }

    stopTimer() {
        if (this.timer !== null) {
            window.clearInterval(this.timer);
            this.timer = null;
        }
    }

    stepFrame(delta) {
        if (this.disabled) return;
        this.frame = (((this.frame + delta) % this.totalFrames) + this.totalFrames) % this.totalFrames;
        this.updateFrame();
    }

    jumpToSlot(index) {
        if (this.disabled) return;
        this.frame = Math.max(0, Math.min(this.totalFrames - 1, index * 2));
        this.updateFrame();
    }

    cycleSpeed() {
        if (this.disabled) return;
        const next = this.speeds[(this.speeds.indexOf(this.speed) + 1) % this.speeds.length];
        this.speed = next;
        this.car.style.transitionDuration = `${Math.round(650 / this.speed)}ms`;
        if (this.playing) this.startTimer();
        this.updateControls();
    }
}

// ---------------------------------------------------------------------------
// Live game view
// ---------------------------------------------------------------------------

function createLiveState() {
    return {
        completed: [],
        draft: "",
        busy: false,
        attempt: 0,
        busyPhase: "",
        busySince: 0,
        waitingFacts: [],
        error: null,
        decisionNote: "",
        requestSeq: 0,
        ticker: null,
    };
}

function humanError(message) {
    const text = String(message || "").trim();
    if (!text) return "Something went wrong before the day could be written. Nothing was counted.";
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(text)) {
        return "The network request failed. Check your connection, then press Try again.";
    }
    if (/abort|timed? ?out/i.test(text)) {
        return "The request took too long and was stopped after 75 seconds. Check your connection, then press Try again.";
    }
    return text;
}

function buildWaitingFacts(yesterday) {
    const facts = [];
    if (yesterday && Array.isArray(yesterday.events)) facts.push(...yesterday.events);
    facts.push("The car makes 5 round trips in 6 fixed hours and seats 4 people each way. A rule cannot change that.");
    facts.push("Full places turn people away at the door. A turned-away wish does not count.");
    facts.push("One model request writes all 8 residents for this day. The engine counts what really happens.");
    return facts;
}

function updateLimitNotice() {
    const live = state.live;
    const wrap = document.getElementById("limit-notice-wrap");
    if (!wrap || !live) return;
    const notice = physicalLimitNotice(live.draft);
    if (!notice) {
        wrap.replaceChildren();
        wrap.hidden = true;
        return;
    }
    wrap.hidden = false;
    wrap.replaceChildren(
        h(
            "div",
            { class: "limit-notice" },
            h("span", { class: "limit-mark", "aria-hidden": "true", text: "!" }),
            h(
                "div",
                null,
                h("strong", { class: "limit-title", text: "FIXED PHYSICAL LIMITS" }),
                h("p", { text: notice }),
            ),
        ),
    );
}

function updateRunButton() {
    const live = state.live;
    const button = document.getElementById("run-day");
    if (!live || !button) return;
    const nextDay = live.completed.length + 1;
    const label =
        live.busy
            ? "Writing the day…"
            : nextDay > 5
              ? "Five days done"
              : `Run Day ${nextDay} with ${live.draft.trim() ? "this rule" : "no rule"}`;
    button.textContent = label;
    button.disabled = live.busy || nextDay > 5;
}

function updateDecisionNote() {
    const live = state.live;
    const note = document.getElementById("decision-note");
    if (!note || !live) return;
    const nextDay = live.completed.length + 1;
    note.textContent =
        live.decisionNote || `Keep it, edit it, or remove it, then press Run Day ${nextDay}. One request will write that day.`;
}

function onRuleInput(event) {
    const live = state.live;
    if (!live || live.busy) return;
    live.draft = event.target.value;
    live.decisionNote = "";
    updateLimitNotice();
    updateRunButton();
    updateDecisionNote();
}

function setDraftFromOutside(value, note = "") {
    const live = state.live;
    if (!live || live.busy) return;
    live.draft = value;
    live.decisionNote = note;
    const input = document.getElementById("rule-input");
    if (input) input.value = value;
    updateLimitNotice();
    updateRunButton();
    updateDecisionNote();
}

function keepRule() {
    const live = state.live;
    if (!live || live.busy) return;
    const last = live.completed[live.completed.length - 1];
    const nextDay = live.completed.length + 1;
    const rule = last ? last.rule : "";
    const note = rule
        ? `Rule kept for Day ${nextDay}. Press Run Day ${nextDay} when ready.`
        : `Day ${nextDay} stays a day with no rule. Press Run Day ${nextDay} when ready.`;
    setDraftFromOutside(rule, note);
    announce(note);
}

function editRule() {
    const live = state.live;
    if (!live || live.busy) return;
    const input = document.getElementById("rule-input");
    if (!input) return;
    input.focus();
    input.select();
    live.decisionNote = `Edit the words above, then press Run Day ${live.completed.length + 1}.`;
    updateDecisionNote();
    announce("Rule text selected. Edit it, then press the run button.");
}

function removeRule() {
    const live = state.live;
    if (!live || live.busy) return;
    const nextDay = live.completed.length + 1;
    const note = `No rule for Day ${nextDay}. Press Run Day ${nextDay} to see what each resident chooses.`;
    setDraftFromOutside("", note);
    announce(note);
}

function updateBusyBox() {
    const live = state.live;
    if (!live) return;
    const phase = document.getElementById("busy-phase");
    if (phase) phase.textContent = live.busyPhase;
    const attempt = document.getElementById("busy-attempt");
    if (attempt) attempt.textContent = `Attempt ${live.attempt} of 2`;
}

function buildBusyBox(day) {
    return h(
        "div",
        { class: "busy-box", id: "busy-box", role: "group", "aria-label": "Model request progress", tabindex: "-1" },
        h("p", { class: "busy-kicker", text: `MODEL IS WRITING DAY ${day}` }),
        h("p", { class: "busy-phase", id: "busy-phase", role: "status", "aria-live": "polite", text: state.live.busyPhase }),
        h("div", { class: "busy-track", "aria-hidden": "true" }, h("span")),
        h("p", { class: "busy-hint", text: "This usually takes 5–15 seconds. Buttons are locked so one click makes one request." }),
        h(
            "p",
            { class: "busy-meta", "aria-hidden": "true" },
            "Elapsed: ",
            h("span", { id: "busy-elapsed", text: "0s" }),
            " · ",
            h("span", { id: "busy-attempt", text: `Attempt ${state.live.attempt} of 2` }),
        ),
        h("p", { class: "busy-fact" }, h("span", { class: "busy-fact-label", text: "WHILE YOU WAIT" }), " ", h("span", { id: "busy-fact", text: state.live.waitingFacts[0] || "" })),
    );
}

function buildErrorBox() {
    const error = state.live.error;
    if (!error) return null;
    return h(
        "div",
        { class: "error-panel", role: "alert", "aria-labelledby": "error-title" },
        h("p", { class: "error-kicker", text: "DAY NOT RUN · NOTHING COUNTED" }),
        h("h2", { id: "error-title", tabindex: "-1", text: error.title }),
        h("p", { class: "error-message", text: error.message }),
        error.detail ? h("p", { class: "error-detail", text: error.detail }) : null,
        h("button", {
            id: "try-again",
            class: "btn btn-primary btn-small",
            type: "button",
            text: "Try again",
            onClick: runLiveDay,
        }),
    );
}

function buildNextActions() {
    const live = state.live;
    if (live.completed.length === 0 || live.completed.length >= 5) return null;
    const nextDay = live.completed.length + 1;
    return h(
        "div",
        { class: "next-actions" },
        h("h2", { class: "next-title", text: `Day ${nextDay}: keep, change or remove the rule?` }),
        h(
            "div",
            { class: "next-buttons" },
            h("button", { class: "btn btn-small", type: "button", text: "Keep this rule", disabled: live.busy, onClick: keepRule }),
            h("button", { class: "btn btn-small", type: "button", text: "Edit rule", disabled: live.busy, onClick: editRule }),
            h("button", { class: "btn btn-small", type: "button", text: "Remove rule", disabled: live.busy, onClick: removeRule }),
        ),
        h("p", { class: "next-note", id: "decision-note", text: live.decisionNote || `Keep it, edit it, or remove it, then press Run Day ${nextDay}. One request will write that day.` }),
    );
}

function renderLiveView() {
    const live = state.live;
    const completed = live.completed;
    const nextDay = completed.length + 1;
    const last = completed.length > 0 ? completed[completed.length - 1] : baseline;
    const previous = completed.length >= 2 ? completed[completed.length - 2] : null;
    const prevLabel = completed.length === 0 ? null : completed.length === 1 ? "ordinary day" : "yesterday";
    const busy = live.busy;

    const panelTitle =
        completed.length === 0
            ? "Write the first rule."
            : nextDay > 5
              ? "Five days are written."
              : `Set the rule for Day ${nextDay}.`;

    const panelKicker =
        completed.length === 0
            ? "LIVE GAME · DAY 1 OF 5"
            : nextDay > 5
              ? "LIVE GAME · COMPLETE"
              : `LIVE GAME · DAY ${completed.length} DONE · NEXT: DAY ${nextDay} OF 5`;

    const textarea = h("textarea", {
        id: "rule-input",
        name: "rule",
        rows: "3",
        spellcheck: "true",
        placeholder: "e.g. Nobody may carry bread uphill.",
        "aria-describedby": "rule-help limit-notice-wrap",
        disabled: busy,
        onInput: onRuleInput,
    });
    textarea.value = live.draft;

    const runButton = h("button", {
        id: "run-day",
        class: "btn btn-primary btn-wide",
        type: "button",
        disabled: busy || nextDay > 5,
        text: busy
            ? "Writing the day…"
            : nextDay > 5
              ? "Five days done"
              : `Run Day ${nextDay} with ${live.draft.trim() ? "this rule" : "no rule"}`,
        onClick: runLiveDay,
    });

    const chips = h(
        "div",
        { class: "rule-chips", role: "group", "aria-label": "Example rules" },
        EXAMPLE_RULES.map((rule) =>
            h("button", {
                class: "rule-chip",
                type: "button",
                text: rule,
                disabled: busy,
                onClick: () => {
                    setDraftFromOutside(rule, `Example placed in the box. Edit it or press Run Day ${completed.length + 1}.`);
                    const input = document.getElementById("rule-input");
                    if (input) input.focus();
                },
            }),
        ),
    );

    const aside = h(
        "aside",
        { class: "rule-panel", "aria-labelledby": "rule-panel-title" },
        h("p", { class: "panel-kicker", text: panelKicker }),
        h("h1", { id: "rule-panel-title", tabindex: "-1", class: "panel-title", text: panelTitle }),
        h("p", { class: "panel-intro", text: "One short sentence. Eight residents will read it their own way; the cable car and the code decide what actually happens." }),
        h(
            "div",
            { class: "rule-field" },
            h(
                "label",
                { class: "field-label", for: "rule-input" },
                "Today's rule ",
                h("span", { class: "field-optional", text: "optional — leave empty for no rule" }),
            ),
            textarea,
            h("div", { id: "limit-notice-wrap", "aria-live": "polite", hidden: true }),
        ),
        h("p", { id: "rule-help", class: "field-help", text: "A rule can ask people to do something funny, kind, strict or awkward. It cannot change the car, the hours or the capacities." }),
        runButton,
        busy ? buildBusyBox(nextDay) : null,
        live.error && !busy ? buildErrorBox() : null,
        buildNextActions(),
        h("p", { class: "panel-cost" }, h("span", { class: "cost-rule", text: "COST" }), " ", COST_NOTE),
        h("p", { class: "panel-call-note", text: "One model request writes all 8 residents for this day. Invalid shapes get one automatic retry." }),
        h("p", { class: "field-label chips-label", text: "Or borrow a light example" }),
        chips,
        h(
            "details",
            { class: "fixed-frame" },
            h("summary", { text: "The fixed frame (rules cannot change it)" }),
            h(
                "ul",
                null,
                h("li", { text: "Six hours: 7:00, 9:00, 11:00, 13:00, 16:00, 19:00. Each plan has six places and 7:00 is always home." }),
                h("li", { text: "One red cable car makes five round trips. Four seats up and four seats down each time." }),
                h("li", { text: "Capacities: Bakery 3, Clinic 2, Observatory 4, Herb Garden 4, School 6. Each house fits 3 people (its owner and up to two guests)." }),
                h("li", { text: "A full place turns people away at the door. People who cannot board stay where they were." }),
            ),
        ),
    );

    const resultPanel = h(
        "section",
        { class: "result-panel", "aria-label": completed.length ? "Latest day result" : "Ordinary day baseline" },
        buildDayResult({ record: last, previous, prevLabel, mode: "live" }),
    );

    state.pendingPlayer = { record: last, disabled: busy };
    return h("div", { class: "play-layout" }, aside, resultPanel);
}

async function runLiveDay() {
    const live = state.live;
    if (!live || state.view !== "live" || live.busy) return;
    if (live.completed.length >= 5) return;

    const day = live.completed.length + 1;
    const rule = String(live.draft || "").trim();
    const yesterday = live.completed[live.completed.length - 1] || baseline;

    live.busy = true;
    live.error = null;
    live.attempt = 1;
    live.busySince = Date.now();
    live.busyPhase = `Asking ${MODEL} to write Day ${day} for all 8 residents.`;
    live.waitingFacts = buildWaitingFacts(yesterday);
    live.requestSeq += 1;
    const seq = live.requestSeq;

    state.focusAfterRender = null;
    renderApp();
    announce(`Day ${day} is being written by the model. Buttons are locked while it works.`);

    const started = Date.now();
    if (live.ticker !== null) window.clearInterval(live.ticker);
    live.ticker = window.setInterval(() => {
        if (!state.live || state.live !== live || !live.busy || live.requestSeq !== seq) return;
        const elapsed = Math.floor((Date.now() - started) / 1000);
        const elapsedEl = document.getElementById("busy-elapsed");
        if (elapsedEl) elapsedEl.textContent = `${elapsed}s`;
        const phaseEl = document.getElementById("busy-phase");
        if (phaseEl && phaseEl.textContent !== live.busyPhase) phaseEl.textContent = live.busyPhase;
        const attemptEl = document.getElementById("busy-attempt");
        const attemptText = `Attempt ${live.attempt} of 2`;
        if (attemptEl && attemptEl.textContent !== attemptText) attemptEl.textContent = attemptText;
        const factEl = document.getElementById("busy-fact");
        if (factEl && live.waitingFacts.length > 0) {
            const fact = live.waitingFacts[Math.floor((Date.now() - started) / 3500) % live.waitingFacts.length];
            if (factEl.textContent !== fact) factEl.textContent = fact;
        }
    }, 250);

    let raw = null;
    let lastErrors = null;
    let failure = null;

    try {
        for (let attempt = 1; attempt <= 2; attempt += 1) {
            live.attempt = attempt;
            live.busyPhase =
                attempt === 1
                    ? `Asking ${MODEL} to write Day ${day} for all 8 residents.`
                    : "The shape was off. Asking once more with the exact JSON form.";
            updateBusyBox();

            try {
                // A stalled connection should end in a readable Try again state,
                // not in locked buttons forever. 75 seconds per model call.
                const controller = new AbortController();
                const timeoutId = window.setTimeout(() => controller.abort(), 75000);
                let reply;
                try {
                    reply = await chatJson(
                        MODEL,
                        buildPromptMessages({ day, rule, yesterday }, attempt === 2 ? lastErrors : null),
                        { signal: controller.signal, reasoning_effort: "none" },
                    );
                } finally {
                    window.clearTimeout(timeoutId);
                }
                const check = validateModelReply(reply);
                if (check.ok) {
                    raw = reply;
                    failure = null;
                    break;
                }
                lastErrors = check.errors;
                failure = { kind: "format", errors: check.errors };
            } catch (error) {
                const message = error && error.message ? error.message : String(error || "");
                if (message === "The model did not answer in the expected form. Try again.") {
                    lastErrors = ["The reply was not valid JSON."];
                    failure = { kind: "format", errors: lastErrors };
                } else {
                    failure = { kind: "api", message };
                    break;
                }
            }
        }
    } finally {
        if (live.ticker !== null) {
            window.clearInterval(live.ticker);
            live.ticker = null;
        }
    }

    if (state.live !== live || live.requestSeq !== seq) return;

    if (!raw) {
        live.busy = false;
        if (failure && failure.kind === "format") {
            live.error = {
                title: "The model's answer was not in the right form.",
                message:
                    "It was asked twice and both answers were unusable. This day did not run and nothing was counted. Try again, or change the rule a little.",
                detail: `Last problem: ${(failure.errors || []).join(" ")}`,
            };
        } else {
            live.error = {
                title: "The request did not finish.",
                message: humanError(failure?.message),
                detail: "Nothing was counted and no day was used. Your rule is still in the box.",
            };
        }
        state.focusAfterRender = "error-title";
        renderApp();
        announce(`${live.error.title} ${live.error.message}`);
        return;
    }

    const normalized = normalizeReply(raw);
    const sim = simulate(planMapFromResidents(normalized.residents), day);
    const record = {
        day,
        rule,
        isBaseline: false,
        reading: normalized.reading,
        residents: normalized.residents,
        sim,
        metrics: sim.metrics,
        events: buildEvents(sim, yesterday.sim || null),
        repairs: normalized.repairs,
    };
    live.completed.push(record);
    live.busy = false;
    live.error = null;
    live.decisionNote = "";
    live.draft = rule;

    if (live.completed.length >= 5) {
        state.finale = { selectedDay: null };
        state.view = "finale";
        state.focusAfterRender = "finale-title";
        renderApp();
        const surprise = chooseBiggestSurprise([baseline, ...live.completed]);
        announce(`Day 5 is done. ${surprise.title} Copy the five-day result or replay any day on the mountain.`);
    } else {
        state.focusAfterRender = "day-heading";
        renderApp();
        announce(
            `Day ${day} is ready. ${sim.metrics.wishesMet} of ${TOTAL_WISHES} wishes came true. ${sim.metrics.missedBoardings} could not board and ${sim.metrics.turnedAway} were turned away.`,
        );
    }
}

// ---------------------------------------------------------------------------
// Demo view
// ---------------------------------------------------------------------------

function createDemoState() {
    const records = [];
    let previousSim = baseline.sim;
    for (const item of DEMO_DAYS) {
        const normalized = normalizeReply({ reading: item.reading, residents: item.residents });
        const sim = simulate(planMapFromResidents(normalized.residents), item.day);
        const record = {
            day: item.day,
            rule: item.rule,
            isBaseline: false,
            reading: normalized.reading,
            residents: normalized.residents,
            sim,
            metrics: sim.metrics,
            events: buildEvents(sim, previousSim),
            repairs: normalized.repairs,
        };
        records.push(record);
        previousSim = sim;
    }
    const history = [baseline, ...records];
    return {
        records,
        history,
        surprise: chooseBiggestSurprise(history),
        selectedDay: 1, // 0 is the ordinary baseline, 1..5 are the example days
    };
}

function renderDemoView() {
    const demo = state.demo;
    const selectedDay = demo.selectedDay;
    const record = selectedDay === 0 ? baseline : demo.records[selectedDay - 1];
    const historyIndex = selectedDay;
    const previous = historyIndex > 0 ? demo.history[historyIndex - 1] : null;
    const prevLabel = selectedDay === 0 ? null : selectedDay === 1 ? "ordinary day" : "yesterday";

    const dayButtons = [
        h("button", {
            class: "tab-btn",
            id: "demo-tab-0",
            type: "button",
            text: "Ordinary day",
            "aria-pressed": String(selectedDay === 0),
            onClick: () => selectDemoDay(0),
        }),
        ...demo.records.map((item) =>
            h("button", {
                class: "tab-btn",
                id: `demo-tab-${item.day}`,
                type: "button",
                text: `Day ${item.day}`,
                "aria-pressed": String(selectedDay === item.day),
                onClick: () => selectDemoDay(item.day),
            }),
        ),
    ];

    state.pendingPlayer = { record, disabled: false };

    return h(
        "div",
        { class: "demo-view" },
        h(
            "div",
            { class: "demo-banner", role: "note", "aria-label": "Example notice" },
            h("span", { class: "demo-mark", "aria-hidden": "true", text: "EXAMPLE" }),
            h("p", { text: DEMO_NOTE }),
        ),
        h(
            "header",
            { class: "demo-head" },
            h("p", { class: "kicker", text: "EXAMPLE GAME · FIVE HAND-WRITTEN DAYS" }),
            h("h1", { id: "demo-title", tabindex: "-1", text: "A week of rules, written by hand." }),
            h(
                "p",
                { class: "lead demo-lead" },
                "The rules, plans and lines here were written by a person. The map, counts, events and surprise title are calculated by the same engine as live play. No model request is made for this example.",
            ),
            h(
                "div",
                { class: "demo-actions" },
                h("button", { class: "btn btn-secondary btn-small", type: "button", text: "Back to start", onClick: goHome }),
                h("button", {
                    id: "demo-live",
                    class: "btn btn-primary btn-small",
                    type: "button",
                    text: signedIn() ? "Play live" : "Connect at the top right to play live",
                    disabled: !signedIn(),
                    onClick: startLive,
                }),
            ),
        ),
        h(
            "nav",
            { class: "day-tabs", "aria-label": "Choose an example day" },
            dayButtons,
        ),
        buildDayResult({ record, previous, prevLabel, mode: "demo" }),
        h(
            "section",
            { class: "demo-finale", "aria-labelledby": "demo-finale-heading" },
            h("p", { class: "kicker", text: "THE EXAMPLE'S FIVE-DAY POSTER" }),
            h("h2", { id: "demo-finale-heading", class: "surprise-title", text: demo.surprise.title }),
            h(
                "p",
                { class: "section-note" },
                "The code picked this title from the largest scaled change between neighbouring days. It is not a score, and there is no correct week.",
            ),
            h(
                "div",
                { class: "finale-actions" },
                h("button", {
                    id: "copy-result",
                    class: "btn btn-primary",
                    type: "button",
                    text: "Copy result",
                    onClick: () => handleCopy(demo.history, "copy-status"),
                }),
            ),
            h("p", { id: "copy-status", class: "copy-status", role: "status", "aria-live": "polite" }),
            buildTimeline(demo.history, demo.surprise.day),
        ),
    );
}

function selectDemoDay(day) {
    if (!state.demo) return;
    state.demo.selectedDay = day;
    state.focusAfterRender = `demo-tab-${day}`;
    renderApp();
}

// ---------------------------------------------------------------------------
// Finale view
// ---------------------------------------------------------------------------

function renderFinaleView() {
    const live = state.live;
    const history = [baseline, ...live.completed];
    const surprise = chooseBiggestSurprise(history);
    if (!state.finale || state.finale.selectedDay === null || state.finale.selectedDay === undefined) {
        state.finale = { selectedDay: surprise.day || live.completed[live.completed.length - 1].day };
    }
    const selectedDay = state.finale.selectedDay;
    const record = live.completed.find((item) => item.day === selectedDay) || live.completed[live.completed.length - 1];
    const index = history.indexOf(record);
    const previous = index > 0 ? history[index - 1] : null;
    const prevLabel = record.day === 1 ? "ordinary day" : "yesterday";

    const replayButtons = live.completed.map((item) =>
        h("button", {
            class: "tab-btn",
            id: `replay-tab-${item.day}`,
            type: "button",
            text: `Day ${item.day}`,
            "aria-pressed": String(record.day === item.day),
            onClick: () => {
                state.finale = { selectedDay: item.day };
                state.focusAfterRender = `replay-tab-${item.day}`;
                renderApp();
            },
        }),
    );

    state.pendingPlayer = { record, disabled: false };

    return h(
        "article",
        { class: "finale", "aria-labelledby": "finale-title" },
        h(
            "header",
            { class: "finale-head" },
            h("p", { class: "kicker", text: "FIVE DAYS · ONE POSTER" }),
            h("h1", { id: "finale-title", class: "finale-title", tabindex: "-1", text: surprise.title }),
            h(
                "p",
                { class: "finale-lead" },
                "Five rules, eight residents, one cable car. The title above is the code's pick for the biggest scaled change between two neighbouring days in the counts. There is no score and no single right answer.",
            ),
            h(
                "div",
                { class: "finale-actions" },
                h("button", {
                    id: "copy-result",
                    class: "btn btn-primary",
                    type: "button",
                    text: "Copy result",
                    onClick: () => handleCopy(history, "copy-status"),
                }),
                h("button", { class: "btn btn-secondary", type: "button", text: "Play again", onClick: playAgain }),
            ),
            h("p", { id: "copy-status", class: "copy-status", role: "status", "aria-live": "polite" }),
        ),
        buildTimeline(history, surprise.day),
        h(
            "section",
            { class: "replay-section", "aria-labelledby": "replay-heading" },
            h(
                "div",
                { class: "section-head" },
                h("h2", { id: "replay-heading", text: "Replay a day on the mountain" }),
                h("p", { class: "section-note", text: "Pick any of the five days to watch its cable car, queues and turns again. The counts stay the same." }),
            ),
            h("div", { class: "day-tabs", role: "group", "aria-label": "Choose a day to replay" }, replayButtons),
            buildDayResult({ record, previous, prevLabel, mode: "finale" }),
        ),
    );
}

// ---------------------------------------------------------------------------
// Routing and lifecycle
// ---------------------------------------------------------------------------

function stopActivePlayer() {
    if (state.activePlayer) {
        state.activePlayer.destroy();
        state.activePlayer = null;
    }
}

function mountPendingPlayer() {
    const pending = state.pendingPlayer;
    state.pendingPlayer = null;
    const host = document.getElementById("map-player");
    if (!pending || !host) return;
    const player = new MapPlayer(host, pending.record, pending.disabled);
    state.activePlayer = player;
    player.init();
}

function renderApp() {
    stopActivePlayer();
    const main = document.getElementById("main");
    if (!main) return;

    let view;
    if (state.view === "live" && state.live) view = renderLiveView();
    else if (state.view === "demo" && state.demo) view = renderDemoView();
    else if (state.view === "finale" && state.live) view = renderFinaleView();
    else view = renderLandingView();

    main.replaceChildren(view);
    mountPendingPlayer();

    if (state.view === "live") updateLimitNotice();

    if (state.focusAfterRender) {
        const target = document.getElementById(state.focusAfterRender);
        state.focusAfterRender = null;
        if (target) target.focus({ preventScroll: false });
    }
}

function startLive() {
    if (!signedIn()) {
        state.focusAfterRender = "start-live";
        announce("Connect at the top right to play live, or see an example without signing in.");
        return;
    }
    state.live = createLiveState();
    state.view = "live";
    state.focusAfterRender = "rule-panel-title";
    renderApp();
    announce("Live game ready. The ordinary day is shown as the baseline. Write a rule for Day 1.");
}

function openDemo() {
    state.demo = createDemoState();
    state.view = "demo";
    state.focusAfterRender = "demo-title";
    renderApp();
}

function goHome() {
    if (state.live && state.live.busy) return;
    state.view = "landing";
    state.focusAfterRender = "hero-title";
    renderApp();
}

function playAgain() {
    if (state.live && state.live.busy) return;
    state.live = null;
    state.finale = null;
    state.view = "landing";
    state.focusAfterRender = "hero-title";
    renderApp();
}

function init() {
    const brand = document.getElementById("brand-home");
    if (brand) {
        brand.addEventListener("click", (event) => {
            event.preventDefault();
            goHome();
        });
    }
    renderApp();

    // Keep the landing button in sync with <polli-connect>. The element owns
    // sign-in; this page only reads api.signedIn(). No key field is created.
    const connectEl = document.querySelector("polli-connect");
    if (connectEl) {
        for (const name of ["change", "polli-connect-change", "connect", "disconnect"]) {
            connectEl.addEventListener(name, updateLandingCta);
        }
    }
    window.setInterval(updateLandingCta, 400);
    window.addEventListener("focus", updateLandingCta);
}

function updateLandingCta() {
    const authed = signedIn();
    if (authed === state.authed) return;
    state.authed = authed;
    const startButton = document.getElementById("start-live");
    if (startButton) {
        startButton.disabled = !authed;
        startButton.textContent = authed ? "Start with a rule" : "Connect at the top right to play live";
    }
    const demoLive = document.getElementById("demo-live");
    if (demoLive) {
        demoLive.disabled = !authed;
        demoLive.textContent = authed ? "Play live" : "Connect at the top right to play live";
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}
